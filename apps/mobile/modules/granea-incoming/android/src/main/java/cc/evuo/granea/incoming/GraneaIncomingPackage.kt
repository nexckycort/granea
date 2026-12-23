package cc.evuo.granea.incoming

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.util.Collections
import java.util.WeakHashMap

/** Expo finds this class by its file name and gives it the activity events. */
class GraneaIncomingPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context?): List<ApplicationLifecycleListener> =
    listOf(object : ApplicationLifecycleListener {
      override fun onCreate(application: Application) = application.registerActivityLifecycleCallbacks(RestoredActivities)
    })

  override fun createReactActivityLifecycleListeners(activityContext: Context?): List<ReactActivityLifecycleListener> =
    listOf(IncomingListener())
}

/**
 * Remembers the activities the system is restoring. `MainActivity` hides the saved state from the listeners,
 * and before Android 10 there is no earlier callback, so there only the recents flag prevents a repeat.
 */
private object RestoredActivities : Application.ActivityLifecycleCallbacks {
  private val restored = Collections.newSetFromMap(WeakHashMap<Activity, Boolean>())

  operator fun contains(activity: Activity) = activity in restored

  override fun onActivityPreCreated(activity: Activity, savedInstanceState: Bundle?) {
    if (savedInstanceState != null) restored += activity
  }
  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
  override fun onActivityStarted(activity: Activity) = Unit
  override fun onActivityResumed(activity: Activity) = Unit
  override fun onActivityPaused(activity: Activity) = Unit
  override fun onActivityStopped(activity: Activity) = Unit
  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
  override fun onActivityDestroyed(activity: Activity) = Unit
}

/** Built inside the constructor of the activity, which has no context to read until `onCreate`. */
private class IncomingListener : ReactActivityLifecycleListener {
  private var context: Context? = null

  override fun onCreate(activity: Activity?, savedInstanceState: Bundle?) {
    if (activity == null) return
    val context = activity.applicationContext
    this.context = context
    Incoming.sweep(context)
    val intent = activity.intent ?: return
    // Recreating the activity delivers its intent again, so photos are taken out of it once received.
    if (Incoming.accept(context, intent, activity in RestoredActivities)) {
      activity.intent = Intent(Intent.ACTION_MAIN).setClass(activity, activity.javaClass)
    }
  }

  override fun onNewIntent(intent: Intent?): Boolean {
    val context = context
    if (context != null && intent != null) Incoming.accept(context, intent, false)
    // Other listeners and React Native still see the intent. `src/app/+native-intent.ts` ignores its URI.
    return false
  }
}
