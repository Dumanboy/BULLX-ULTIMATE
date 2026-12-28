package io.bullx.console

import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL

object BullxWorkerApi {
    fun createTask(baseUrl: String, accessCode: String, deviceId: String, instruction: String, context: JSONObject?): JSONObject {
        val body = JSONObject().apply {
            put("instruction", instruction)
            if (context != null) put("context", context)
        }
        return request(baseUrl, "/api/operator/tasks", "POST", accessCode, deviceId, body)
    }

    fun listTasks(baseUrl: String, accessCode: String, deviceId: String): List<JSONObject> {
        val rows = request(baseUrl, "/api/operator/tasks", "GET", accessCode, deviceId, null).optJSONArray("tasks") ?: return emptyList()
        return (0 until rows.length()).mapNotNull { rows.optJSONObject(it) }
    }

    fun getTask(baseUrl: String, accessCode: String, deviceId: String, taskId: String) =
        request(baseUrl, "/api/operator/tasks/$taskId", "GET", accessCode, deviceId, null)

    fun approveTask(baseUrl: String, accessCode: String, deviceId: String, taskId: String) =
        request(baseUrl, "/api/operator/tasks/$taskId/approve", "POST", accessCode, deviceId, JSONObject())

    fun rejectTask(baseUrl: String, accessCode: String, deviceId: String, taskId: String) =
        request(baseUrl, "/api/operator/tasks/$taskId/reject", "POST", accessCode, deviceId, JSONObject())

    private fun request(baseUrl: String, path: String, method: String, accessCode: String, deviceId: String, body: JSONObject?): JSONObject {
        require(accessCode.length >= 24) { "ابتدا کد فعال‌سازی را ثبت کن." }
        require(deviceId.matches(Regex("^[a-fA-F0-9]{32}$"))) { "شناسه دستگاه معتبر نیست." }
        val uri = URI(baseUrl.trimEnd('/'))
        require(uri.scheme == "https" || (uri.scheme == "http" && (uri.host == "10.0.2.2" || uri.host == "localhost"))) {
            "آدرس Worker باید HTTPS باشد."
        }
        val connection = (URL(uri.toString() + path).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            instanceFollowRedirects = false
            connectTimeout = 12_000
            readTimeout = 25_000
            useCaches = false
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Cache-Control", "no-store")
            setRequestProperty("x-bullx-access-code", accessCode)
            setRequestProperty("x-bullx-device-id", deviceId)
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
        }
        try {
            if (body != null) connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val bytes = stream?.use { input ->
                val output = ByteArrayOutputStream()
                val buffer = ByteArray(4096)
                var total = 0
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    total += count
                    if (total > 750_000) throw IllegalStateException("پاسخ اپراتور بیش از حد بزرگ است.")
                    output.write(buffer, 0, count)
                }
                output.toByteArray()
            } ?: ByteArray(0)
            val text = String(bytes, Charsets.UTF_8)
            val json = try { JSONObject(text) } catch (_: Exception) { JSONObject() }
            if (code !in 200..299) throw IllegalStateException(json.optString("error").ifBlank { "خطای Worker: HTTP $code" })
            return json
        } finally {
            connection.disconnect()
        }
    }
}
