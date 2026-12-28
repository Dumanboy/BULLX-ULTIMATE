package io.bullx.console

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

private val WorkerBg = Color(0xFF07111D)
private val WorkerPanel = Color(0xFF111E2E)
private val WorkerRaised = Color(0xFF17283B)
private val WorkerMint = Color(0xFF55E6C1)
private val WorkerText = Color(0xFFF1F6FC)
private val WorkerMuted = Color(0xFF94A8BC)
private val WorkerWarn = Color(0xFFE5C48D)
private val WorkerGood = Color(0xFF72D7A5)

private data class WorkerChatLine(val role: String, val text: String)

@Composable
fun WorkerOperatorScreen(
    baseUrl: String,
    accessCode: String,
    deviceId: String,
    accessReady: Boolean,
    reportContext: JSONObject?
) {
    val scope = rememberCoroutineScope()
    val lines = remember { mutableStateListOf<WorkerChatLine>() }
    var input by remember { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("آماده دریافت دستور") }
    var error by remember { mutableStateOf<String?>(null) }
    var approvalTaskId by remember { mutableStateOf<String?>(null) }
    var approvalSummary by remember { mutableStateOf<String?>(null) }
    var approvalBusy by remember { mutableStateOf(false) }

    LaunchedEffect(baseUrl, accessCode, deviceId, accessReady) {
        if (!accessReady) return@LaunchedEffect
        runCatching {
            withContext(Dispatchers.IO) { BullxWorkerApi.listTasks(baseUrl, accessCode, deviceId) }
        }.onSuccess { tasks ->
            if (lines.isEmpty()) {
                tasks.reversed().forEach { task ->
                    lines.add(WorkerChatLine("assistant", renderOperatorTask(task)))
                    if (task.optString("status") == "approval_required") {
                        approvalTaskId = task.optString("id").takeIf { it.isNotBlank() }
                        approvalSummary = task.optString("summary")
                    }
                }
            }
        }
    }

    val sendTask: () -> Unit = {
        val command = input.trim()
        if (command.isNotBlank() && !sending && accessReady) {
            input = ""
            error = null
            lines.add(WorkerChatLine("user", command))
            lines.add(WorkerChatLine("assistant", "در حال تحلیل دستور و ساخت برنامهٔ اجرا…"))
            sending = true
            status = "در حال برنامه‌ریزی"
            scope.launch {
                try {
                    var task = withContext(Dispatchers.IO) {
                        BullxWorkerApi.createTask(
                            baseUrl, accessCode, deviceId, command,
                            reportContext?.let { report ->
                                JSONObject().put("chain", report.optString("chain"))
                                    .put("mode", report.optString("mode"))
                                    .put("opportunityCount", report.optInt("opportunityCount"))
                                    .put("summary", report.optString("detail").take(1500))
                            }
                        )
                    }
                    val id = task.optString("id")
                    var attempts = 0
                    while (task.optString("status") == "running" && id.isNotBlank() && attempts < 35) {
                        delay(1_000L)
                        task = withContext(Dispatchers.IO) { BullxWorkerApi.getTask(baseUrl, accessCode, deviceId, id) }
                        attempts++
                    }
                    val taskStatus = task.optString("status", "unknown")
                    status = workerStatusLabel(taskStatus)
                    approvalTaskId = if (taskStatus == "approval_required") id else null
                    approvalSummary = if (taskStatus == "approval_required") task.optString("summary") else null
                    lines[lines.lastIndex] = WorkerChatLine("assistant", renderOperatorTask(task))
                } catch (e: Exception) {
                    error = e.message ?: "اجرای دستور ناموفق بود."
                    status = "نیازمند بررسی"
                    lines[lines.lastIndex] = WorkerChatLine("assistant", "خطا: \${error.orEmpty()}")
                } finally {
                    sending = false
                }
            }
        }
    }

    val decideApproval: (Boolean) -> Unit = { approve ->
        val id = approvalTaskId
        if (!id.isNullOrBlank() && !approvalBusy) {
            approvalBusy = true
            scope.launch {
                try {
                    val task = withContext(Dispatchers.IO) {
                        if (approve) BullxWorkerApi.approveTask(baseUrl, accessCode, deviceId, id)
                        else BullxWorkerApi.rejectTask(baseUrl, accessCode, deviceId, id)
                    }
                    lines.add(WorkerChatLine("assistant", renderOperatorTask(task)))
                    approvalTaskId = null
                    approvalSummary = null
                    status = workerStatusLabel(task.optString("status"))
                } catch (e: Exception) {
                    error = e.message ?: "ثبت تصمیم ناموفق بود."
                } finally {
                    approvalBusy = false
                }
            }
        }
    }

    Column(
        Modifier.fillMaxSize().background(WorkerBg).padding(horizontal = 13.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Card(
            colors = CardDefaults.cardColors(containerColor = WorkerPanel),
            shape = RoundedCornerShape(22.dp),
            border = BorderStroke(1.dp, WorkerMint.copy(alpha = 0.3f))
        ) {
            Column(Modifier.fillMaxWidth().padding(15.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("BULLX  /  GENERAL OPERATOR", color = WorkerMint, fontWeight = FontWeight.Black, fontSize = 10.sp, letterSpacing = 1.1.sp)
                        Text("اپراتور عمومی", color = WorkerText, fontWeight = FontWeight.Black, fontSize = 21.sp)
                    }
                    Surface(color = WorkerGood.copy(alpha = 0.14f), shape = RoundedCornerShape(50)) {
                        Text("TASK WORKER", color = WorkerGood, fontSize = 9.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp))
                    }
                }
                Text("دستور را به زبان خودت بنویس. اپراتور آن را به کارهای مشخص تقسیم می‌کند، ابزار متصل را انتخاب می‌کند و نتیجه را ثبت می‌کند.", color = WorkerMuted, fontSize = 10.sp, lineHeight = 16.sp)
                Divider(color = Color(0xFF29465A))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("وضعیت:", color = WorkerMuted, fontSize = 10.sp)
                    Spacer(Modifier.width(6.dp))
                    Text(status, color = WorkerMint, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                }
            }
        }

        if (!accessReady) WorkerNotice("برای استفاده از اپراتور، ابتدا کد فعال‌سازی را در تنظیمات ثبت کن.", WorkerWarn)
        if (error != null) WorkerNotice(error.orEmpty(), WorkerWarn)

        if (approvalTaskId != null) {
            Card(colors = CardDefaults.cardColors(containerColor = Color(0xFF332B1E)), shape = RoundedCornerShape(16.dp), border = BorderStroke(1.dp, WorkerWarn.copy(alpha = 0.35f))) {
                Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("تأیید اقدام بیرونی", color = WorkerWarn, fontWeight = FontWeight.Bold)
                    Text(approvalSummary.orEmpty(), color = WorkerText, fontSize = 11.sp)
                    Text("این اقدام خارج از BULLX اثر می‌گذارد و تا تأیید صریح تو اجرا نمی‌شود.", color = WorkerMuted, fontSize = 10.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { decideApproval(true) }, enabled = !approvalBusy, modifier = Modifier.weight(1f), colors = ButtonDefaults.buttonColors(containerColor = WorkerMint, contentColor = WorkerBg)) {
                            Text(if (approvalBusy) "در حال ثبت…" else "تأیید و اجرا", fontWeight = FontWeight.Bold)
                        }
                        OutlinedButton(onClick = { decideApproval(false) }, enabled = !approvalBusy, modifier = Modifier.weight(1f)) {
                            Text("رد کردن", color = WorkerText)
                        }
                    }
                }
            }
        }

        Card(Modifier.weight(1f).fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = WorkerPanel), shape = RoundedCornerShape(18.dp), border = BorderStroke(1.dp, Color(0xFF27394C))) {
            if (lines.isEmpty()) {
                Column(Modifier.fillMaxSize().padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("چه کاری انجام بدهم؟", color = WorkerMint, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Text("نمونه دستورها:", color = WorkerMuted, fontSize = 10.sp)
                    listOf(
                        "سلامت شش شبکه BULLX را بررسی و گزارش کن.",
                        "برای بهبود موتور فلش‌لون BULLX برنامهٔ اجرایی بنویس.",
                        "ظرفیت خواندنی فلش‌لون Arbitrum را بررسی کن.",
                        "وضعیت مخزن GitHub پروژه را گزارش کن."
                    ).forEach { example ->
                        Surface(onClick = { input = example }, color = WorkerRaised, shape = RoundedCornerShape(12.dp), border = BorderStroke(1.dp, Color(0xFF2C4157))) {
                            Text(example, color = WorkerText, fontSize = 10.sp, modifier = Modifier.fillMaxWidth().padding(11.dp))
                        }
                    }
                }
            } else {
                LazyColumn(Modifier.fillMaxSize().padding(11.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                    itemsIndexed(lines) { _, line ->
                        val user = line.role == "user"
                        Surface(
                            color = if (user) Color(0xFF17384A) else WorkerRaised,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, if (user) WorkerMint.copy(alpha = 0.2f) else Color(0xFF2C4157))
                        ) {
                            Column(Modifier.fillMaxWidth().padding(11.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                Text(if (user) "شما" else "اپراتور BULLX", color = if (user) WorkerMint else WorkerWarn, fontWeight = FontWeight.Bold, fontSize = 9.sp)
                                Text(line.text, color = WorkerText, fontSize = 10.sp, lineHeight = 16.sp)
                            }
                        }
                    }
                }
            }
        }

        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            OutlinedTextField(
                value = input,
                onValueChange = { input = it.take(5000) },
                modifier = Modifier.weight(1f),
                enabled = accessReady && !sending,
                placeholder = { Text("مثلاً: یک گزارش از وضعیت شبکه‌ها تهیه کن…", fontSize = 10.sp) },
                minLines = 1,
                maxLines = 4,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = WorkerMint, unfocusedBorderColor = Color(0xFF3B5066),
                    focusedTextColor = WorkerText, unfocusedTextColor = WorkerText, cursorColor = WorkerMint
                )
            )
            Button(
                onClick = sendTask,
                enabled = accessReady && input.isNotBlank() && !sending,
                colors = ButtonDefaults.buttonColors(containerColor = WorkerMint, contentColor = WorkerBg),
                modifier = Modifier.height(54.dp),
                shape = RoundedCornerShape(14.dp)
            ) { Text(if (sending) "…" else "اجرا", fontWeight = FontWeight.Black) }
        }
        Text("ابزارهای فعال محدود به اتصال‌های مجاز هستند. معامله، انتقال وجه، امضای تراکنش و اجرای فرمان دلخواه در این اپراتور فعال نیست.", color = WorkerMuted, fontSize = 9.sp, lineHeight = 14.sp)
    }
}

@Composable
private fun WorkerNotice(text: String, color: Color) {
    Surface(color = color.copy(alpha = 0.1f), shape = RoundedCornerShape(12.dp), border = BorderStroke(1.dp, color.copy(alpha = 0.3f))) {
        Text(text, color = WorkerText, fontSize = 10.sp, modifier = Modifier.fillMaxWidth().padding(10.dp))
    }
}
private fun workerStatusLabel(status: String): String = when (status) {
    "completed" -> "تکمیل شد"
    "partially_completed" -> "بخشی انجام شد"
    "approval_required" -> "منتظر تأیید"
    "needs_connector" -> "اتصال ابزار لازم است"
    "failed" -> "ناموفق"
    "rejected" -> "رد شد"
    else -> status
}
private fun renderOperatorTask(task: JSONObject): String {
    val output = StringBuilder()
    output.append(task.optString("summary", "گزارش اپراتور"))
    output.append("\nوضعیت: ").append(workerStatusLabel(task.optString("status", "unknown")))
    val plan = task.optJSONObject("plan")
    val unsupported = plan?.optJSONArray("unsupportedActions") ?: JSONArray()
    for (i in 0 until unsupported.length()) output.append("\nنیاز به اتصال: ").append(unsupported.optString(i))
    val results = task.optJSONArray("results") ?: JSONArray()
    for (i in 0 until results.length()) {
        val item = results.optJSONObject(i) ?: continue
        output.append("\n\n").append(item.optString("tool")).append(": ").append(item.optString("status"))
        val result = item.optJSONObject("result")
        if (result != null) {
            val content = result.optString("content")
            output.append("\n").append(if (content.isNotBlank()) content.take(9000) else result.toString(2).take(5000))
        }
        item.optString("error").takeIf { it.isNotBlank() }?.let { output.append("\nخطا: ").append(it) }
    }
    return output.toString().take(14000)
}
