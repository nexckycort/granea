package cc.evuo.granea.face

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.os.IBinder
import android.os.Looper
import android.os.ParcelFileDescriptor
import java.io.Closeable
import java.io.File
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

internal class FaceScanClient(private val context: Context) : Closeable {
  private class Connection : ServiceConnection {
    val remote = CompletableFuture<IFaceScan>()
    override fun onServiceConnected(name: ComponentName, binder: IBinder) {
      remote.complete(IFaceScan.Stub.asInterface(binder))
    }
    override fun onServiceDisconnected(name: ComponentName) {
      remote.completeExceptionally(IllegalStateException("Face service disconnected"))
    }
    override fun onBindingDied(name: ComponentName) = onServiceDisconnected(name)
    override fun onNullBinding(name: ComponentName) = onServiceDisconnected(name)
  }

  private var connection: Connection? = null
  private var closed = false

  @Synchronized
  private fun connect(): Connection {
    check(!closed)
    return connection ?: Connection().also {
      check(context.bindService(Intent(context, FaceScanService::class.java), it, Context.BIND_AUTO_CREATE))
      connection = it
    }
  }

  @Synchronized
  private fun release(current: Connection) {
    if (connection !== current) return
    connection = null
    context.unbindService(current)
  }

  fun detect(path: String): List<Map<*, *>> {
    check(Looper.myLooper() != Looper.getMainLooper())
    val current = connect()
    try {
      val service = current.remote.get(15, TimeUnit.SECONDS)
      return ParcelFileDescriptor.open(File(path), ParcelFileDescriptor.MODE_READ_ONLY).use { preview ->
        service.detect(preview).map { it as Map<*, *> }
      }
    } catch (error: Exception) {
      release(current)
      throw error
    }
  }

  @Synchronized
  override fun close() {
    closed = true
    connection?.let { release(it) }
  }
}
