package floorbeat.phone

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.lang.ref.WeakReference

/**
 * The app's main screen, watched (expo autolinking registers this package): a link handed to it while it is already
 * there (a tapped notification, an App Link) becomes its intent, so the address the app starts at is that link.
 *
 * Why: when Android brings the app's task back after its process had died, it re-creates the screen with the intent it
 * was first opened with (the launcher's, no address) and hands the notification's intent to onNewIntent. React Native
 * reads the address to start at from getIntent() and does not update it there, so an alert tapped then opened the home
 * screen instead (found on the emulator, 2026-12-21). Android's own advice: setIntent(newIntent).
 */
class FloorBeatPackage : Package {
    override fun createReactActivityLifecycleListeners(activityContext: Context?): List<ReactActivityLifecycleListener> =
        listOf(LinkIntentListener)
}

object LinkIntentListener : ReactActivityLifecycleListener {
    private var screen: WeakReference<Activity>? = null

    override fun onCreate(activity: Activity?, savedInstanceState: Bundle?) {
        screen = activity?.let { WeakReference(it) }
    }

    override fun onNewIntent(intent: Intent?): Boolean {
        val data = intent?.data ?: return false
        if (data.scheme == "https" || data.scheme == "floorbeat") screen?.get()?.intent = intent
        return false   // React Native and expo-linking still get it as a link event, as before
    }
}
