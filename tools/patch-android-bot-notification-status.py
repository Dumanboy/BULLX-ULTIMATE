from pathlib import Path

APP = Path("project/android/app/src/main/java/io/bullx/console")

def rep(text, old, new, label):
    n = text.count(old)
    if n != 1:
        raise SystemExit(f"{label}: expected exactly one match, found {n}")
    return text.replace(old, new, 1)

# Android can block notifications globally or per-channel even when the runtime
# permission has been granted. Return an explicit delivery result to the UI.
notification_path = APP / "BotNotifications.kt"
notification = notification_path.read_text()
old_permission_and_sender = '''    fun hasPermission(context: Context): Boolean =
        Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    fun sendOpportunity(context: Context, title: String, detail: String) {
        if (!hasPermission(context)) return
        createChannel(context)
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val pending = launch?.let {
            PendingIntent.getActivity(context, 8601, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(context, CHANNEL_ID) else {
            @Suppress("DEPRECATION")
            Notification.Builder(context)
        }
        builder.setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("BULLX · نامزد آربیتراژ")
            .setContentText(title)
            .setStyle(Notification.BigTextStyle().bigText(detail))
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_EVENT)
        if (pending != null) builder.setContentIntent(pending)
        context.getSystemService(NotificationManager::class.java).notify(8601, builder.build())
    }
'''
new_permission_and_sender = '''    fun hasPermission(context: Context): Boolean {
        val runtimePermissionGranted = Build.VERSION.SDK_INT < 33 ||
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        val manager = context.getSystemService(NotificationManager::class.java)
        return runtimePermissionGranted && manager.areNotificationsEnabled()
    }

    fun sendOpportunity(context: Context, title: String, detail: String): Boolean {
        if (!hasPermission(context)) return false
        createChannel(context)
        val manager = context.getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = manager.getNotificationChannel(CHANNEL_ID)
            if (channel == null || channel.importance == NotificationManager.IMPORTANCE_NONE) return false
        }
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val pending = launch?.let {
            PendingIntent.getActivity(context, 8601, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(context, CHANNEL_ID) else {
            @Suppress("DEPRECATION")
            Notification.Builder(context)
        }
        builder.setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("BULLX · نامزد آربیتراژ")
            .setContentText(title)
            .setStyle(Notification.BigTextStyle().bigText(detail))
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_EVENT)
        if (pending != null) builder.setContentIntent(pending)
        manager.notify(8601, builder.build())
        return true
    }
'''
notification = rep(notification, old_permission_and_sender, new_permission_and_sender, "notification permission and delivery")
notification_path.write_text(notification)

# Only claim delivery when Android accepted the notification; otherwise show a
# precise blocked/throttled status in the bot panel.
screen_path = APP / "SmartBotScreen.kt"
screen = screen_path.read_text()
old_alert = '''                        BotNotifications.sendOpportunity(context, title, detail)
                        lastKey = routeKey
                        lastAlertAt = now
                    }
                    status = "نامزد دارای سود خالص تخمینی مثبت پیدا شد؛ اعلان ارسال شد."
'''
new_alert = '''                        val delivered = BotNotifications.sendOpportunity(context, title, detail)
                        lastKey = routeKey
                        lastAlertAt = now
                        status = if (delivered) {
                            "فرصت با سود خالص تخمینی مثبت شناسایی و اعلان اندروید تحویل شد."
                        } else {
                            "فرصت شناسایی شد، اما اندروید اعلان را مسدود کرده است؛ مجوز و تنظیمات اعلان را بررسی کن."
                        }
                    } else {
                        status = "این مسیر هنوز واجد شرایط است؛ برای جلوگیری از اعلان تکراری، محدودیت ۹۰ثانیه‌ای اعمال شد."
                    }
'''
screen = rep(screen, old_alert, new_alert, "truthful bot notification status")
screen_path.write_text(screen)

# Fail the build if the patch accidentally leaves the old fire-and-forget path.
assert "fun sendOpportunity(context: Context, title: String, detail: String): Boolean" in notification
assert "manager.areNotificationsEnabled()" in notification
assert "NotificationManager.IMPORTANCE_NONE" in notification
assert "val delivered = BotNotifications.sendOpportunity(context, title, detail)" in screen
assert "اعلان اندروید تحویل شد" in screen
assert "اندروید اعلان را مسدود کرده است" in screen
assert "معاملهٔ خودکار غیرفعال است" in screen
print("SMART_BOT_NOTIFICATION_CHECKS_OK: permission, channel state, truthful delivery and alert throttle")
