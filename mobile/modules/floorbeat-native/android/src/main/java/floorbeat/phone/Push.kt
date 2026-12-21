package floorbeat.phone

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.google.firebase.FirebaseApp
import com.google.firebase.installations.FirebaseInstallations
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONArray
import org.json.JSONObject

/**
 * Push on this phone: its Firebase Installation ID (FID), which the server sends alerts to (the app registers
 * it with the server on every open), the person's language (the app says it; notifications are worded in it),
 * and a pushed alert shown and passed to the open app so its inbox refreshes at once. The last alerts pushed
 * are kept (recent), so a tap on one draws it at once, before the server is asked.
 *
 * The same preferences as the 3.0.1 app (file and keys), so an update keeps the FID and the language.
 */
object Push {
    private const val PREFS = "floorbeat_push"
    private const val KEY_FID = "fid"
    private const val KEY_LOCALE = "locale"
    private const val KEY_RECENT = "recent"
    private const val RECENT_MAX = 30

    /** What the open app hears: a push came ("push", its id), the FID changed ("installation"). Set while the app listens. */
    @Volatile
    var listener: ((event: String, value: String) -> Unit)? = null

    private val main = Handler(Looper.getMainLooper())

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** Whether this build has a Firebase project (google-services.json): without it, no push. */
    fun configured(context: Context): Boolean = FirebaseApp.getApps(context).isNotEmpty()

    fun locale(context: Context): String = prefs(context).getString(KEY_LOCALE, null) ?: "en"

    fun setLocale(context: Context, locale: String) {
        if (locale in setOf("en", "hi", "gu")) prefs(context).edit().putString(KEY_LOCALE, locale).apply()
    }

    /**
     * This phone's FID, registered with FCM ("" when push is not set up in this build). Registering is
     * repeated on every ask (FCM keeps it fresh; a registration unused for 270 days lapses).
     */
    fun installation(context: Context, done: (String) -> Unit) {
        if (!configured(context)) return done("")
        val known = prefs(context).getString(KEY_FID, null).orEmpty()
        try {
            FirebaseMessaging.getInstance().register().addOnCompleteListener {
                FirebaseInstallations.getInstance().id.addOnCompleteListener { task ->
                    val fid = if (task.isSuccessful) task.result.orEmpty() else known
                    if (fid.isNotEmpty() && fid != known) prefs(context).edit().putString(KEY_FID, fid).apply()
                    done(fid)
                }
            }
        } catch (e: Exception) {
            done(known)
        }
    }

    /** FCM registered this phone (first start, or its FID changed): kept, and the open app told (it tells the server). */
    fun registered(context: Context, fid: String) {
        prefs(context).edit().putString(KEY_FID, fid).apply()
        tell("installation", fid)
    }

    fun unregistered(context: Context, fid: String) {
        if (prefs(context).getString(KEY_FID, null) == fid) prefs(context).edit().remove(KEY_FID).apply()
    }

    /** A pushed alert: shown, kept with the recent ones, and the open app told. */
    fun received(context: Context, data: Map<String, String>) {
        val message = PushMessage.from(data) ?: return
        Notifications.createChannels(context)
        Notifications.show(context, message, locale(context))
        remember(context, data)
        tell("push", message.id)
    }

    /** The alerts pushed lately, newest first, as the server sent them (JSON array of objects). */
    fun recent(context: Context): String = prefs(context).getString(KEY_RECENT, null) ?: "[]"

    private fun remember(context: Context, data: Map<String, String>) {
        try {
            val item = JSONObject().put("received_at", System.currentTimeMillis())
            for ((key, value) in data) item.put(key, value)
            val before = JSONArray(recent(context))
            val after = JSONArray().put(item)
            val id = data["notification_id"].orEmpty()
            for (i in 0 until before.length()) {
                if (after.length() >= RECENT_MAX) break
                val old = before.optJSONObject(i) ?: continue
                if (id.isNotEmpty() && old.optString("notification_id") == id) continue
                after.put(old)
            }
            prefs(context).edit().putString(KEY_RECENT, after.toString()).apply()
        } catch (e: Exception) {
            // keeping it is a nicety: the alert has been shown
        }
    }

    private fun tell(event: String, value: String) {
        main.post { listener?.invoke(event, value) }
    }
}
