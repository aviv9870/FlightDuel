package com.flightduel.blep2p

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.*
import android.bluetooth.le.*
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import android.util.Base64
import com.getcapacitor.*
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.util.UUID

@CapacitorPlugin(
    name = "BleP2P",
    permissions = [
        Permission(strings = [Manifest.permission.BLUETOOTH_SCAN], alias = "bleScan"),
        Permission(strings = [Manifest.permission.BLUETOOTH_CONNECT], alias = "bleConnect"),
        Permission(strings = [Manifest.permission.BLUETOOTH_ADVERTISE], alias = "bleAdvertise"),
        Permission(strings = [Manifest.permission.ACCESS_FINE_LOCATION], alias = "location")
    ]
)
class BleP2PPlugin : Plugin() {

    companion object {
        private val CCCD_UUID: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
    }

    private lateinit var bluetoothManager: BluetoothManager
    private var bluetoothAdapter: BluetoothAdapter? = null

    private var serviceUuid: UUID? = null
    private var rxUuid: UUID? = null
    private var txUuid: UUID? = null

    // Host state
    private var isHostMode = false
    private var gattServer: BluetoothGattServer? = null
    private var advertiser: BluetoothLeAdvertiser? = null
    private var txCharacteristic: BluetoothGattCharacteristic? = null
    private var subscribedDevice: BluetoothDevice? = null // the one phone we talk to: first a candidate, then locked
    private var lockedPeerId: String? = null
    private var hostNegotiatedMtu = 20
    private var hostName = ""
    private var originalAdapterName: String? = null

    private val mainHandler = Handler(Looper.getMainLooper())

    // Exactly one chunk is in flight at a time: Android drops notifications/writes issued
    // before the previous one was reported as sent.
    private val sendLock = Any()
    private var pendingSendCall: PluginCall? = null
    private val sendTimeout = Runnable { finishSend("BLE send timed out") }

    // Guest state
    private var scanner: BluetoothLeScanner? = null
    private var bluetoothGatt: BluetoothGatt? = null
    private var remoteRxChar: BluetoothGattCharacteristic? = null
    private var negotiatedMtu = 180
    private var pendingConnectCall: PluginCall? = null
    private val discoveredDevices = mutableMapOf<String, BluetoothDevice>()

    override fun load() {
        bluetoothManager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
        bluetoothAdapter = bluetoothManager.adapter
    }

    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val aliases = arrayOf("bleScan", "bleConnect", "bleAdvertise")
            if (hasAllPermissions(aliases)) {
                call.resolve(JSObject().put("granted", true))
            } else {
                requestPermissionForAliases(aliases, call, "blePermissionsCallback")
            }
        } else {
            if (hasAllPermissions(arrayOf("location"))) {
                call.resolve(JSObject().put("granted", true))
            } else {
                requestPermissionForAliases(arrayOf("location"), call, "blePermissionsCallback")
            }
        }
    }

    @PermissionCallback
    private fun blePermissionsCallback(call: PluginCall) {
        val granted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            hasAllPermissions(arrayOf("bleScan", "bleConnect", "bleAdvertise"))
        } else {
            hasAllPermissions(arrayOf("location"))
        }
        call.resolve(JSObject().put("granted", granted))
    }

    private fun hasAllPermissions(aliases: Array<String>): Boolean {
        return aliases.all { getPermissionState(it) == PermissionState.GRANTED }
    }

    // ==================== HOST (GATT SERVER — COMPATIBLE WITH BLUEFY & iOS) ====================

    @SuppressLint("MissingPermission")
    @PluginMethod
    fun startHosting(call: PluginCall) {
        val sUuid = call.getString("serviceUuid") ?: return call.reject("Missing serviceUuid")
        val rUuid = call.getString("rxUuid") ?: return call.reject("Missing rxUuid")
        val tUuid = call.getString("txUuid") ?: return call.reject("Missing txUuid")
        val roomCode = call.getString("roomCode") ?: return call.reject("Missing roomCode")

        val adapter = bluetoothAdapter ?: return call.reject("Bluetooth not supported")
        if (!adapter.isEnabled) return call.reject("Bluetooth is disabled")

        cleanupAll()
        isHostMode = true
        hostNegotiatedMtu = 20
        lockedPeerId = null
        serviceUuid = UUID.fromString(sUuid)
        rxUuid = UUID.fromString(rUuid)
        txUuid = UUID.fromString(tUuid)

        advertiser = adapter.bluetoothLeAdvertiser
            ?: return call.reject("BLE advertising is not supported or Bluetooth is off")

        hostName = "FD-$roomCode"
        try {
            val current = adapter.name
            if (current != null && !current.startsWith("FD-")) originalAdapterName = current
            adapter.name = hostName
        } catch (_: Exception) {}

        val server = bluetoothManager.openGattServer(context, gattServerCallback)
            ?: return call.reject("Could not open GATT server")
        gattServer = server
        val service = BluetoothGattService(serviceUuid, BluetoothGattService.SERVICE_TYPE_PRIMARY)

        val rxChar = BluetoothGattCharacteristic(
            rxUuid,
            BluetoothGattCharacteristic.PROPERTY_WRITE or BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE,
            BluetoothGattCharacteristic.PERMISSION_WRITE
        )

        val txChar = BluetoothGattCharacteristic(
            txUuid,
            BluetoothGattCharacteristic.PROPERTY_NOTIFY or BluetoothGattCharacteristic.PROPERTY_READ,
            BluetoothGattCharacteristic.PERMISSION_READ
        )
        val cccd = BluetoothGattDescriptor(
            CCCD_UUID,
            BluetoothGattDescriptor.PERMISSION_READ or BluetoothGattDescriptor.PERMISSION_WRITE
        )
        txChar.addDescriptor(cccd)
        txCharacteristic = txChar

        service.addCharacteristic(rxChar)
        service.addCharacteristic(txChar)
        // Advertising starts from onServiceAdded, so a guest never connects to a half-built server
        if (!server.addService(service)) {
            cleanupAll()
            return call.reject("Could not register GATT service")
        }
        notifyState("hosting")
        call.resolve()
    }

    /**
     * BluetoothAdapter.setName is asynchronous. Advertising before it is applied would put the phone's
     * original (possibly long) name in the scan response and fail with ADVERTISE_FAILED_DATA_TOO_LARGE.
     */
    @SuppressLint("MissingPermission")
    private fun advertiseWhenNameReady(server: BluetoothGattServer, attemptsLeft: Int) {
        if (gattServer !== server) return // hosting was cancelled meanwhile
        val nameReady = bluetoothAdapter?.name == hostName
        if (nameReady || attemptsLeft <= 0) {
            startAdvertising(includeName = nameReady)
        } else {
            mainHandler.postDelayed({ advertiseWhenNameReady(server, attemptsLeft - 1) }, 100)
        }
    }

    @SuppressLint("MissingPermission")
    private fun startAdvertising(includeName: Boolean) {
        try { advertiser?.stopAdvertising(advertiseCallback) } catch (_: Exception) {}
        val settings = AdvertiseSettings.Builder()
            .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
            .setConnectable(true)
            .setTimeout(0)
            .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH)
            .build()

        // Primary packet carries 128-bit Service UUID only (fits cleanly inside 31-byte BLE limit on Galaxy!)
        val data = AdvertiseData.Builder()
            .setIncludeDeviceName(false)
            .addServiceUuid(ParcelUuid(serviceUuid))
            .build()

        // Scan response carries the device/room name ("FD-XXXX") so iOS / Bluefy sees it cleanly
        val scanResponse = AdvertiseData.Builder()
            .setIncludeDeviceName(includeName)
            .build()

        advertiser?.startAdvertising(settings, data, scanResponse, advertiseCallback)
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    fun stopHosting(call: PluginCall) {
        cleanupAll()
        notifyState("idle")
        call.resolve()
    }

    /** Both players approved: only this phone may talk to us from now on, and the room disappears from scans. */
    @SuppressLint("MissingPermission")
    @PluginMethod
    fun lockPeer(call: PluginCall) {
        val peer = subscribedDevice ?: return call.reject("No guest connected")
        lockedPeerId = peer.address
        try { advertiser?.stopAdvertising(advertiseCallback) } catch (_: Exception) {}
        call.resolve()
    }

    /** Drops the current candidate and keeps the room open for another attempt. */
    @SuppressLint("MissingPermission")
    @PluginMethod
    fun kickPeer(call: PluginCall) {
        val peer = subscribedDevice
        subscribedDevice = null
        lockedPeerId = null
        finishSend("Guest removed")
        if (peer != null) dropDevice(peer)
        reopenRoom()
        call.resolve()
    }

    @SuppressLint("MissingPermission")
    private fun dropDevice(device: BluetoothDevice) {
        try {
            // cancelConnection only closes links this server also registered for
            gattServer?.connect(device, false)
            gattServer?.cancelConnection(device)
        } catch (_: Exception) {}
    }

    private fun reopenRoom() {
        val server = gattServer ?: return
        hostNegotiatedMtu = 20
        notifyState("hosting", "peer_left")
        mainHandler.post { advertiseWhenNameReady(server, 20) }
    }

    private val advertiseCallback = object : AdvertiseCallback() {
        override fun onStartFailure(errorCode: Int) {
            if (errorCode == ADVERTISE_FAILED_ALREADY_STARTED) return
            notifyState("disconnected", "advertise_error_$errorCode")
        }
    }

    @SuppressLint("MissingPermission")
    private val gattServerCallback = object : BluetoothGattServerCallback() {
        override fun onServiceAdded(status: Int, service: BluetoothGattService) {
            val server = gattServer ?: return
            if (status == BluetoothGatt.GATT_SUCCESS) {
                mainHandler.post { advertiseWhenNameReady(server, 20) }
            } else {
                notifyState("disconnected", "service_error_$status")
            }
        }

        override fun onNotificationSent(device: BluetoothDevice, status: Int) {
            finishSend(if (status == BluetoothGatt.GATT_SUCCESS) null else "Notify failed ($status)")
        }

        override fun onCharacteristicReadRequest(
            device: BluetoothDevice,
            requestId: Int,
            offset: Int,
            characteristic: BluetoothGattCharacteristic
        ) {
            gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, offset, ByteArray(0))
        }

        override fun onDescriptorReadRequest(
            device: BluetoothDevice,
            requestId: Int,
            offset: Int,
            descriptor: BluetoothGattDescriptor
        ) {
            val value = if (device.address == subscribedDevice?.address) {
                BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
            } else {
                BluetoothGattDescriptor.DISABLE_NOTIFICATION_VALUE
            }
            gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, offset, value)
        }

        override fun onConnectionStateChange(device: BluetoothDevice, status: Int, newState: Int) {
            if (newState == BluetoothProfile.STATE_DISCONNECTED && device.address == subscribedDevice?.address) {
                subscribedDevice = null
                finishSend("Guest disconnected")
                if (lockedPeerId != null) notifyState("disconnected", "guest_disconnected") else reopenRoom()
            }
        }

        override fun onMtuChanged(device: BluetoothDevice, mtu: Int) {
            val current = subscribedDevice
            if (current != null && current.address != device.address) return
            hostNegotiatedMtu = maxOf(20, minOf(mtu - 3, 240))
            notifyListeners("mtuChanged", JSObject().put("mtu", hostNegotiatedMtu))
        }

        override fun onDescriptorWriteRequest(
            device: BluetoothDevice,
            requestId: Int,
            descriptor: BluetoothGattDescriptor,
            preparedWrite: Boolean,
            responseNeeded: Boolean,
            offset: Int,
            value: ByteArray?
        ) {
            if (descriptor.uuid == CCCD_UUID) {
                val current = subscribedDevice
                if (current != null && current.address != device.address) {
                    // Another phone while a guest is being approved or already locked in
                    if (responseNeeded) {
                        gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_WRITE_NOT_PERMITTED, 0, null)
                    }
                    dropDevice(device)
                    return
                }
                if (responseNeeded) {
                    gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, 0, null)
                }
                if (value != null && value.contentEquals(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)) {
                    if (current != null) return // repeated subscription of the same phone
                    subscribedDevice = device
                    notifyListeners("mtuChanged", JSObject().put("mtu", hostNegotiatedMtu))
                    notifyState("connected")
                } else if (current != null) {
                    subscribedDevice = null
                    finishSend("Guest unsubscribed")
                    if (lockedPeerId != null) notifyState("disconnected", "guest_unsubscribed") else reopenRoom()
                }
            }
        }

        override fun onCharacteristicWriteRequest(
            device: BluetoothDevice,
            requestId: Int,
            characteristic: BluetoothGattCharacteristic,
            preparedWrite: Boolean,
            responseNeeded: Boolean,
            offset: Int,
            value: ByteArray?
        ) {
            if (characteristic.uuid == rxUuid && value != null && device.address == subscribedDevice?.address) {
                val b64 = Base64.encodeToString(value, Base64.NO_WRAP)
                notifyListeners("chunkReceived", JSObject().put("base64", b64))
            }
            if (responseNeeded) {
                gattServer?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, 0, null)
            }
        }
    }

    // ==================== GUEST (GATT CLIENT) ====================

    @SuppressLint("MissingPermission")
    @PluginMethod
    fun startScanning(call: PluginCall) {
        val sUuid = call.getString("serviceUuid") ?: return call.reject("Missing serviceUuid")
        val adapter = bluetoothAdapter ?: return call.reject("Bluetooth not supported")
        if (!adapter.isEnabled) return call.reject("Bluetooth is disabled")

        cleanupAll()
        isHostMode = false
        serviceUuid = UUID.fromString(sUuid)
        discoveredDevices.clear()

        scanner = adapter.bluetoothLeScanner
        val filter = ScanFilter.Builder()
            .setServiceUuid(ParcelUuid(serviceUuid))
            .build()
        val settings = ScanSettings.Builder()
            .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
            .build()

        scanner?.startScan(listOf(filter), settings, scanCallback)
        notifyState("scanning")
        call.resolve()
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    fun stopScanning(call: PluginCall) {
        scanner?.stopScan(scanCallback)
        call.resolve()
    }

    @SuppressLint("MissingPermission")
    private val scanCallback = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            val device = result.device ?: return
            val deviceId = device.address
            discoveredDevices[deviceId] = device

            val localName = result.scanRecord?.deviceName ?: device.name ?: ""
            val roomCode = if (localName.startsWith("FD-")) localName.removePrefix("FD-") else localName

            val data = JSObject()
                .put("deviceId", deviceId)
                .put("roomCode", if (roomCode.isNotEmpty()) roomCode else deviceId.takeLast(4))
                .put("localName", localName)
                .put("rssi", result.rssi)

            notifyListeners("roomFound", data)
        }
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    fun connect(call: PluginCall) {
        val deviceId = call.getString("deviceId") ?: return call.reject("Missing deviceId")
        val sUuid = call.getString("serviceUuid") ?: return call.reject("Missing serviceUuid")
        val rUuid = call.getString("rxUuid") ?: return call.reject("Missing rxUuid")
        val tUuid = call.getString("txUuid") ?: return call.reject("Missing txUuid")

        val device = discoveredDevices[deviceId] ?: return call.reject("Device not found")

        serviceUuid = UUID.fromString(sUuid)
        rxUuid = UUID.fromString(rUuid)
        txUuid = UUID.fromString(tUuid)
        pendingConnectCall = call

        scanner?.stopScan(scanCallback)
        notifyState("connecting")

        bluetoothGatt = device.connectGatt(context, false, gattClientCallback, BluetoothDevice.TRANSPORT_LE)
    }

    @SuppressLint("MissingPermission")
    private val gattClientCallback = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
            if (newState == BluetoothProfile.STATE_CONNECTED) {
                gatt.requestMtu(512)
            } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                pendingConnectCall?.reject("Disconnected during handshake")
                pendingConnectCall = null
                finishSend("Host disconnected")
                gatt.close()
                if (bluetoothGatt !== gatt) return // an older attempt
                bluetoothGatt = null
                remoteRxChar = null
                notifyState("disconnected", "remote_disconnect")
            }
        }

        override fun onMtuChanged(gatt: BluetoothGatt, mtu: Int, status: Int) {
            negotiatedMtu = if (status == BluetoothGatt.GATT_SUCCESS) maxOf(20, mtu - 3) else 20
            gatt.discoverServices()
        }

        override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
            val svc = gatt.getService(serviceUuid)
            if (svc == null) {
                pendingConnectCall?.reject("FlightDuel BLE service not found")
                pendingConnectCall = null
                return
            }
            remoteRxChar = svc.getCharacteristic(rxUuid)
            val txChar = svc.getCharacteristic(txUuid)
            if (remoteRxChar == null || txChar == null) {
                pendingConnectCall?.reject("Required characteristics missing")
                pendingConnectCall = null
                return
            }
            gatt.setCharacteristicNotification(txChar, true)
            val cccd = txChar.getDescriptor(CCCD_UUID)
            if (cccd != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    gatt.writeDescriptor(cccd, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)
                } else {
                    @Suppress("DEPRECATION")
                    cccd.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
                    @Suppress("DEPRECATION")
                    gatt.writeDescriptor(cccd)
                }
            }
        }

        override fun onCharacteristicWrite(gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) {
            finishSend(if (status == BluetoothGatt.GATT_SUCCESS) null else "Write failed ($status)")
        }

        override fun onDescriptorWrite(gatt: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
            if (descriptor.uuid == CCCD_UUID && status == BluetoothGatt.GATT_SUCCESS) {
                notifyState("connected")
                pendingConnectCall?.resolve(JSObject().put("mtu", negotiatedMtu))
                pendingConnectCall = null
            }
        }

        override fun onCharacteristicChanged(gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray) {
            val b64 = Base64.encodeToString(value, Base64.NO_WRAP)
            notifyListeners("chunkReceived", JSObject().put("base64", b64))
        }

        @Suppress("DEPRECATION")
        override fun onCharacteristicChanged(gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                val bytes = characteristic.value ?: return
                val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
                notifyListeners("chunkReceived", JSObject().put("base64", b64))
            }
        }
    }

    // ==================== SEND & CLEANUP ====================

    @SuppressLint("MissingPermission")
    @PluginMethod
    fun sendChunk(call: PluginCall) {
        val b64 = call.getString("base64") ?: return call.reject("Missing base64")
        val bytes = Base64.decode(b64, Base64.DEFAULT)

        if (isHostMode) {
            val server = gattServer ?: return call.reject("GATT server not active")
            val device = subscribedDevice ?: return call.reject("No guest connected")
            val txChar = txCharacteristic ?: return call.reject("TX char missing")

            beginSend(call) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    server.notifyCharacteristicChanged(device, txChar, false, bytes) == BluetoothStatusCodes.SUCCESS
                } else {
                    @Suppress("DEPRECATION")
                    txChar.value = bytes
                    @Suppress("DEPRECATION")
                    server.notifyCharacteristicChanged(device, txChar, false)
                }
            }
        } else {
            val gatt = bluetoothGatt ?: return call.reject("Not connected")
            val rxChar = remoteRxChar ?: return call.reject("RX char missing")
            beginSend(call) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    gatt.writeCharacteristic(
                        rxChar, bytes, BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE
                    ) == BluetoothStatusCodes.SUCCESS
                } else {
                    @Suppress("DEPRECATION")
                    rxChar.writeType = BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE
                    @Suppress("DEPRECATION")
                    rxChar.value = bytes
                    @Suppress("DEPRECATION")
                    gatt.writeCharacteristic(rxChar)
                }
            }
        }
    }

    /** Registers the call, then hands the chunk to the BLE stack; finishSend settles the call. */
    private fun beginSend(call: PluginCall, write: () -> Boolean) {
        synchronized(sendLock) {
            if (pendingSendCall != null) return call.reject("Previous chunk still in flight")
            pendingSendCall = call
        }
        mainHandler.postDelayed(sendTimeout, 2000)
        val accepted = try { write() } catch (_: Exception) { false }
        if (!accepted) finishSend("BLE stack rejected chunk")
    }

    private fun finishSend(error: String?) {
        val call = synchronized(sendLock) {
            val pending = pendingSendCall
            pendingSendCall = null
            pending
        } ?: return
        mainHandler.removeCallbacks(sendTimeout)
        if (error == null) call.resolve() else call.reject(error)
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    fun disconnect(call: PluginCall) {
        cleanupAll()
        notifyState("disconnected", "user_disconnect")
        call.resolve()
    }

    @SuppressLint("MissingPermission")
    private fun cleanupAll() {
        try { scanner?.stopScan(scanCallback) } catch (_: Exception) {}
        try { advertiser?.stopAdvertising(advertiseCallback) } catch (_: Exception) {}
        try { bluetoothGatt?.disconnect(); bluetoothGatt?.close() } catch (_: Exception) {}
        try { subscribedDevice?.let { gattServer?.cancelConnection(it) } } catch (_: Exception) {}
        try { gattServer?.close() } catch (_: Exception) {}
        finishSend("Connection closed")
        // Give the phone its own Bluetooth name back
        originalAdapterName?.let { name ->
            try { bluetoothAdapter?.name = name } catch (_: Exception) {}
        }
        originalAdapterName = null
        bluetoothGatt = null
        remoteRxChar = null
        gattServer = null
        subscribedDevice = null
        lockedPeerId = null
    }

    override fun handleOnDestroy() {
        cleanupAll()
        super.handleOnDestroy()
    }

    private fun notifyState(state: String, reason: String? = null) {
        val obj = JSObject().put("state", state)
        if (reason != null) obj.put("reason", reason)
        notifyListeners("stateChanged", obj)
    }
}
