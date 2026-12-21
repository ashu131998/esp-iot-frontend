package floorbeat.phone

import android.Manifest
import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.webkit.CookieManager
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * What the app's JavaScript asks the phone (modules/floorbeat-native/index.ts): the same calls the 3.0.1 app's
 * pages made through its bridge (Bridge.kt there): hello (the app, the phone, notifications, battery, all at
 * once), notificationsState, the settings screens, installation (this phone's FID for push), setLanguage; and,
 * new, the last pushed alerts (recentPushes) and the web view's cookies (a page kept in the web view signs in
 * with its own session). Events: onPush (an alert came while the app is open), onInstallation (the FID changed).
 */
class FloorBeatNativeModule : Module() {
    private val context: Context
        get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

    /** The 3.0.1 app's preferences (MainActivity's): an update keeps whether notifications were asked for. */
    private val prefs get() = context.getSharedPreferences("floorbeat_app", Context.MODE_PRIVATE)

    override fun definition() = ModuleDefinition {
        Name("FloorBeatNative")

        Events("onPush", "onInstallation")

        // The channels are made at every start (cheap; their names follow the phone's language).
        OnCreate {
            appContext.reactContext?.let { Notifications.createChannels(it) }
        }

        OnStartObserving {
            Push.listener = { event, value ->
                sendEvent(if (event == "push") "onPush" else "onInstallation", mapOf("value" to value))
            }
        }

        OnStopObserving {
            Push.listener = null
        }

        Function("hello") {
            val power = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
            val family = family()
            mapOf(
                "version" to versionName(),
                "notifications" to notificationsState(),
                "push" to Push.configured(context),
                "maker" to family,
                "unrestricted" to (power?.isIgnoringBatteryOptimizations(context.packageName) ?: false),
                "autostart" to PhoneMaker.autostartScreens(family).any { (pkg, cls) -> resolves(Intent().setComponent(ComponentName(pkg, cls))) },
                "android" to Build.VERSION.SDK_INT,
            )
        }

        Function("notificationsState") { notificationsState() }

        /** Called just before Android's own "Allow notifications?" question: a refusal afterwards reads as "blocked". */
        Function("markNotificationsAsked") {
            prefs.edit().putBoolean("asked_notifications", true).apply()
        }

        Function("openNotificationSettings") {
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
            } else {
                appDetails()
            }
            start(intent) || start(appDetails())
        }

        /** The app's page in Settings: Battery → Unrestricted lives there on most phones. */
        Function("openBatterySettings") { start(appDetails()) }

        /** The maker's "start on its own" screen when the phone has one; else the app's page in Settings. */
        Function("openAutostartSettings") {
            var opened = false
            for ((pkg, cls) in PhoneMaker.autostartScreens(family())) {
                if (start(Intent().setComponent(ComponentName(pkg, cls)))) {
                    opened = true
                    break
                }
            }
            if (!opened) start(appDetails())
            opened
        }

        AsyncFunction("installation") { promise: Promise ->
            Push.installation(context) { fid -> promise.resolve(fid) }
        }

        Function("setLanguage") { locale: String ->
            Push.setLocale(context, locale)
        }

        Function("recentPushes") { Push.recent(context) }

        /** The cookies the web view sends to `url` ("name=value; …", httpOnly ones too): whether a page is signed in. */
        Function("cookies") { url: String ->
            CookieManager.getInstance().getCookie(url) ?: ""
        }

        AsyncFunction("setCookie") { url: String, cookie: String, promise: Promise ->
            val manager = CookieManager.getInstance()
            manager.setCookie(url, cookie) { ok ->
                manager.flush()
                promise.resolve(ok)
            }
        }.runOnQueue(Queues.MAIN)

        AsyncFunction("clearCookies") { promise: Promise ->
            val manager = CookieManager.getInstance()
            manager.removeAllCookies { removed ->
                manager.flush()
                promise.resolve(removed)
            }
        }.runOnQueue(Queues.MAIN)
    }

    /** "on"; "off" (not asked yet: the app asks); "blocked" (refused, or switched off: only Settings turns it on). */
    private fun notificationsState(): String {
        if (Notifications.state(context) == "on") return "on"
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            val asked = prefs.getBoolean("asked_notifications", false)
            val activity: Activity? = appContext.currentActivity
            val wouldAsk = activity != null && ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.POST_NOTIFICATIONS)
            return if (asked && !wouldAsk) "blocked" else "off"
        }
        return "blocked"   // allowed, but switched off in Settings (the app, or its alarm channel)
    }

    private fun versionName(): String = try {
        context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: ""
    } catch (e: Exception) {
        ""
    }

    private fun family() = PhoneMaker.family(Build.MANUFACTURER, Build.BRAND)

    private fun appDetails() = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))

    private fun resolves(intent: Intent): Boolean =
        try { intent.resolveActivity(context.packageManager) != null } catch (e: Exception) { false }

    private fun start(intent: Intent): Boolean = try {
        if (resolves(intent)) {
            val activity = appContext.currentActivity
            if (activity != null) activity.startActivity(intent) else context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            true
        } else {
            false
        }
    } catch (e: Exception) {
        false   // a maker's screen that will not open for other apps
    }
}
