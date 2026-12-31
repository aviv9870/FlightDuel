import Foundation
import Capacitor
import CoreBluetooth

@objc(BleP2PPlugin)
public class BleP2PPlugin: CAPPlugin, CBCentralManagerDelegate, CBPeripheralDelegate, CBPeripheralManagerDelegate {

    // MARK: - BLE Managers
    private var centralManager: CBCentralManager?
    private var peripheralManager: CBPeripheralManager?

    // MARK: - Config UUIDs
    private var serviceUUID: CBUUID?
    private var rxUUID: CBUUID?
    private var txUUID: CBUUID?

    // MARK: - Host (Peripheral) State
    private var pendingHostRoomCode: String?
    private var txCharacteristic: CBMutableCharacteristic?
    private var rxCharacteristic: CBMutableCharacteristic?
    private var subscribedCentral: CBCentral?
    private var pendingTxQueue: [Data] = []
    private var isHostMode = false

    // MARK: - Guest (Central) State
    private var discoveredPeripherals: [String: CBPeripheral] = [:]
    private var connectedPeripheral: CBPeripheral?
    private var remoteRxCharacteristic: CBCharacteristic?
    private var remoteTxCharacteristic: CBCharacteristic?
    private var pendingScan = false
    private var connectCall: CAPPluginCall?

    // MARK: - Permissions
    @objc func requestPermissions(_ call: CAPPluginCall) {
        if centralManager == nil {
            centralManager = CBCentralManager(delegate: self, queue: .main)
        }
        if peripheralManager == nil {
            peripheralManager = CBPeripheralManager(delegate: self, queue: .main)
        }
        let authorized: Bool
        if #available(iOS 13.1, *) {
            authorized = CBManager.authorization == .allowedAlways || CBManager.authorization == .notDetermined
        } else {
            authorized = true
        }
        call.resolve(["granted": authorized])
    }

    // MARK: - Host Flow (Peripheral / GATT Server)
    @objc func startHosting(_ call: CAPPluginCall) {
        guard let svc = call.getString("serviceUuid"),
              let rx = call.getString("rxUuid"),
              let tx = call.getString("txUuid"),
              let roomCode = call.getString("roomCode") else {
            call.reject("Missing required UUIDs or roomCode")
            return
        }

        cleanupAll()
        isHostMode = true
        serviceUUID = CBUUID(string: svc)
        rxUUID = CBUUID(string: rx)
        txUUID = CBUUID(string: tx)
        pendingHostRoomCode = roomCode

        if peripheralManager == nil {
            peripheralManager = CBPeripheralManager(delegate: self, queue: .main)
        } else if peripheralManager?.state == .poweredOn {
            setupGattServiceAndAdvertise()
        }

        notifyState("hosting")
        call.resolve()
    }

    private func setupGattServiceAndAdvertise() {
        guard let pm = peripheralManager,
              let sUUID = serviceUUID,
              let rUUID = rxUUID,
              let tUUID = txUUID,
              let roomCode = pendingHostRoomCode else { return }

        pm.removeAllServices()

        let rxChar = CBMutableCharacteristic(
            type: rUUID,
            properties: [.write, .writeWithoutResponse],
            value: nil,
            permissions: [.writeable]
        )
        let txChar = CBMutableCharacteristic(
            type: tUUID,
            properties: [.notify, .read],
            value: nil,
            permissions: [.readable]
        )

        self.rxCharacteristic = rxChar
        self.txCharacteristic = txChar

        let service = CBMutableService(type: sUUID, primary: true)
        service.characteristics = [rxChar, txChar]
        pm.add(service)

        // iOS reliably advertises LocalName + ServiceUUIDs across iOS & Android
        let adData: [String: Any] = [
            CBAdvertisementDataServiceUUIDsKey: [sUUID],
            CBAdvertisementDataLocalNameKey: "FD-\(roomCode)"
        ]
        pm.startAdvertising(adData)
    }

    @objc func stopHosting(_ call: CAPPluginCall) {
        peripheralManager?.stopAdvertising()
        peripheralManager?.removeAllServices()
        subscribedCentral = nil
        pendingHostRoomCode = nil
        isHostMode = false
        notifyState("idle")
        call.resolve()
    }

    // MARK: - Guest Flow (Central / GATT Client)
    @objc func startScanning(_ call: CAPPluginCall) {
        guard let svc = call.getString("serviceUuid") else {
            call.reject("Missing serviceUuid")
            return
        }

        cleanupAll()
        isHostMode = false
        serviceUUID = CBUUID(string: svc)
        discoveredPeripherals.removeAll()
        pendingScan = true

        if centralManager == nil {
            centralManager = CBCentralManager(delegate: self, queue: .main)
        } else if centralManager?.state == .poweredOn {
            beginCentralScan()
        }

        notifyState("scanning")
        call.resolve()
    }

    private func beginCentralScan() {
        guard let cm = centralManager, let sUUID = serviceUUID else { return }
        pendingScan = false
        cm.scanForPeripherals(
            withServices: [sUUID],
            options: [CBCentralManagerScanOptionAllowDuplicatesKey: false]
        )
    }

    @objc func stopScanning(_ call: CAPPluginCall) {
        centralManager?.stopScan()
        pendingScan = false
        call.resolve()
    }

    @objc func connect(_ call: CAPPluginCall) {
        guard let deviceId = call.getString("deviceId"),
              let svc = call.getString("serviceUuid"),
              let rx = call.getString("rxUuid"),
              let tx = call.getString("txUuid") else {
            call.reject("Missing connection parameters")
            return
        }

        guard let peripheral = discoveredPeripherals[deviceId] else {
            call.reject("Device not found in scan cache")
            return
        }

        serviceUUID = CBUUID(string: svc)
        rxUUID = CBUUID(string: rx)
        txUUID = CBUUID(string: tx)
        connectCall = call
        centralManager?.stopScan()
        notifyState("connecting")

        connectedPeripheral = peripheral
        peripheral.delegate = self
        centralManager?.connect(peripheral, options: nil)
    }

    @objc func disconnect(_ call: CAPPluginCall) {
        cleanupAll()
        notifyState("disconnected", reason: "user_disconnect")
        call.resolve()
    }

    // MARK: - Bidirectional Chunk Send
    @objc func sendChunk(_ call: CAPPluginCall) {
        guard let base64 = call.getString("base64"),
              let data = Data(base64Encoded: base64) else {
            call.reject("Invalid base64 payload")
            return
        }

        if isHostMode {
            guard let pm = peripheralManager,
                  let txChar = txCharacteristic,
                  let central = subscribedCentral else {
                call.reject("No guest subscribed")
                return
            }
            let sent = pm.updateValue(data, for: txChar, onSubscribedCentrals: [central])
            if !sent {
                pendingTxQueue.append(data)
            }
            call.resolve()
        } else {
            guard let peripheral = connectedPeripheral,
                  let rxChar = remoteRxCharacteristic else {
                call.reject("Not connected to host")
                return
            }
            let writeType: CBCharacteristicWriteType = rxChar.properties.contains(.writeWithoutResponse)
                ? .withoutResponse
                : .withResponse
            peripheral.writeValue(data, for: rxChar, type: writeType)
            call.resolve()
        }
    }

    // MARK: - CBPeripheralManagerDelegate (Host)
    public func peripheralManagerDidUpdateState(_ peripheral: CBPeripheralManager) {
        if peripheral.state == .poweredOn && isHostMode && pendingHostRoomCode != nil {
            setupGattServiceAndAdvertise()
        }
    }

    public func peripheralManager(_ peripheral: CBPeripheralManager, central: CBCentral, didSubscribeTo characteristic: CBCharacteristic) {
        subscribedCentral = central
        peripheral.stopAdvertising()
        notifyState("connected")
    }

    public func peripheralManager(_ peripheral: CBPeripheralManager, central: CBCentral, didUnsubscribeFrom characteristic: CBCharacteristic) {
        if subscribedCentral?.identifier == central.identifier {
            subscribedCentral = nil
            notifyState("disconnected", reason: "guest_left")
        }
    }

    public func peripheralManager(_ peripheral: CBPeripheralManager, didReceiveWrite requests: [CBATTRequest]) {
        for req in requests {
            if let data = req.value {
                notifyListeners("chunkReceived", data: ["base64": data.base64EncodedString()])
            }
            peripheral.respond(to: req, withResult: .success)
        }
    }

    public func peripheralManagerIsReady(toUpdateSubscribers peripheral: CBPeripheralManager) {
        guard let txChar = txCharacteristic, let central = subscribedCentral else { return }
        while !pendingTxQueue.isEmpty {
            let next = pendingTxQueue[0]
            if peripheral.updateValue(next, for: txChar, onSubscribedCentrals: [central]) {
                pendingTxQueue.removeFirst()
            } else {
                break
            }
        }
    }

    // MARK: - CBCentralManagerDelegate (Guest)
    public func centralManagerDidUpdateState(_ central: CBCentralManager) {
        if central.state == .poweredOn && pendingScan {
            beginCentralScan()
        }
    }

    public func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber) {
        let localName = (advertisementData[CBAdvertisementDataLocalNameKey] as? String) ?? peripheral.name ?? ""
        let roomCode = localName.hasPrefix("FD-") ? String(localName.dropFirst(3)) : localName
        let deviceId = peripheral.identifier.uuidString
        discoveredPeripherals[deviceId] = peripheral

        notifyListeners("roomFound", data: [
            "deviceId": deviceId,
            "roomCode": roomCode.isEmpty ? deviceId.prefix(4).uppercased() : roomCode,
            "localName": localName,
            "rssi": RSSI.intValue
        ])
    }

    public func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        guard let sUUID = serviceUUID else { return }
        peripheral.discoverServices([sUUID])
    }

    public func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        connectCall?.reject(error?.localizedDescription ?? "Failed to connect")
        connectCall = nil
        notifyState("disconnected", reason: "connect_failed")
    }

    public func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        connectedPeripheral = nil
        remoteRxCharacteristic = nil
        remoteTxCharacteristic = nil
        notifyState("disconnected", reason: error?.localizedDescription ?? "remote_disconnect")
    }

    // MARK: - CBPeripheralDelegate (Guest)
    public func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        guard error == nil, let services = peripheral.services else {
            connectCall?.reject("Service discovery failed")
            connectCall = nil
            return
        }
        for service in services where service.uuid == serviceUUID {
            var chars: [CBUUID] = []
            if let rx = rxUUID { chars.append(rx) }
            if let tx = txUUID { chars.append(tx) }
            peripheral.discoverCharacteristics(chars, for: service)
        }
    }

    public func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        guard error == nil, let chars = service.characteristics else {
            connectCall?.reject("Characteristics discovery failed")
            connectCall = nil
            return
        }
        for char in chars {
            if char.uuid == rxUUID {
                remoteRxCharacteristic = char
            } else if char.uuid == txUUID {
                remoteTxCharacteristic = char
                peripheral.setNotifyValue(true, for: char)
            }
        }
    }

    public func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic, error: Error?) {
        if let err = error {
            connectCall?.reject(err.localizedDescription)
            connectCall = nil
            return
        }
        if characteristic.isNotifying {
            let maxLen = peripheral.maximumWriteValueLength(for: .withoutResponse)
            notifyState("connected")
            connectCall?.resolve(["mtu": max(20, maxLen)])
            connectCall = nil
        }
    }

    public func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        guard error == nil, let data = characteristic.value else { return }
        notifyListeners("chunkReceived", data: ["base64": data.base64EncodedString()])
    }

    // MARK: - Helpers
    private func cleanupAll() {
        centralManager?.stopScan()
        if let p = connectedPeripheral {
            centralManager?.cancelPeripheralConnection(p)
        }
        connectedPeripheral = nil
        remoteRxCharacteristic = nil
        remoteTxCharacteristic = nil
        peripheralManager?.stopAdvertising()
        peripheralManager?.removeAllServices()
        subscribedCentral = nil
        pendingTxQueue.removeAll()
    }

    private func notifyState(_ state: String, reason: String? = nil) {
        var payload: [String: Any] = ["state": state]
        if let r = reason { payload["reason"] = r }
        notifyListeners("stateChanged", data: payload)
    }
}
