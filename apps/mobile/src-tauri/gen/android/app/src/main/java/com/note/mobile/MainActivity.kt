package com.note.mobile

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Looper
import android.provider.MediaStore
import android.view.HapticFeedbackConstants
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.annotation.RequiresApi
import androidx.core.app.ActivityCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import org.json.JSONObject
import java.io.File
import java.util.Base64

class MainActivity : TauriActivity() {
  companion object {
    private const val UI_PREFS = "note_ui"
    private const val KEY_THEME = "theme"
    private val LIGHT_BG = 0xFFFAF8F3.toInt()
    private val DARK_BG = 0xFF141210.toInt()
    const val EXTRA_ROUTE = "note.route"
    const val MAX_SHARE_CHARS = 10000
  }

  // 当前安全区与输入法高度（CSS px）；由 insets 监听在 UI 线程写入、JS 桥线程读取（M185-02）
  @Volatile private var insetTop: Float = 0f
  @Volatile private var insetRight: Float = 0f
  @Volatile private var insetBottom: Float = 0f
  @Volatile private var insetLeft: Float = 0f
  @Volatile private var kbHeight: Float = 0f
  // 返回键桥：onBackPressed 调页面 window.__noteHandleBack() 逐级收起（M185-04）
  @Volatile private var webViewRef: WebView? = null
  // 原生入口暂存（M185-05）：分享文本与启动路由（快捷方式 / 通知点按）各取一次即清空
  @Volatile private var pendingShareText: String? = null
  @Volatile private var pendingRoute: String? = null
  // 同步生命周期桥（M196-01）：ConnectivityManager 回调随网络变化通知页面
  private var networkCallback: ConnectivityManager.NetworkCallback? = null
  // insets 按帧合并与按变量去重（M186-01）：只记录 UI 线程最近一次实际写进页面的值
  private var pushedTop: Float = Float.NaN
  private var pushedRight: Float = Float.NaN
  private var pushedBottom: Float = Float.NaN
  private var pushedLeft: Float = Float.NaN
  private var pushedKb: Float = Float.NaN
  private var pushScheduled = false

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    applyBootBackground(savedDarkMode())
    captureIntent(intent)
    registerNetworkCallback()
  }

  // 回到前台（含从后台切回 / 解锁屏幕）：通知前端立即同步一次并重置退避（M196-01）
  override fun onResume() {
    super.onResume()
    notifyNativeForeground()
  }

  override fun onDestroy() {
    val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
    val callback = networkCallback
    if (cm != null && callback != null) {
      try {
        cm.unregisterNetworkCallback(callback)
      } catch (_: Exception) {
        // 已注销或系统回收时忽略
      }
    }
    networkCallback = null
    super.onDestroy()
  }

  private fun isNetworkOnline(): Boolean {
    val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
    val network = cm.activeNetwork ?: return false
    val caps = cm.getNetworkCapabilities(network) ?: return false
    return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
  }

  private fun registerNetworkCallback() {
    val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
    val request = NetworkRequest.Builder()
      .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
      .build()
    val callback = object : ConnectivityManager.NetworkCallback() {
      override fun onAvailable(network: Network) {
        notifyNetworkChanged(isNetworkOnline())
      }

      override fun onLost(network: Network) {
        notifyNetworkChanged(isNetworkOnline())
      }

      override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
        notifyNetworkChanged(caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET))
      }
    }
    try {
      cm.registerNetworkCallback(request, callback)
      networkCallback = callback
    } catch (_: Exception) {
      // 注册失败时退回 WebView 自带的 online/offline 事件
    }
  }

  private fun notifyNetworkChanged(online: Boolean) {
    val view = webViewRef ?: return
    view.post { view.evaluateJavascript("window.__noteNativeNetwork&&window.__noteNativeNetwork($online)", null) }
  }

  private fun notifyNativeForeground() {
    val view = webViewRef ?: return
    view.post { view.evaluateJavascript("window.__noteNativeForeground&&window.__noteNativeForeground()", null) }
  }

  // 应用在前台时来分享 / 点通知 / 点快捷方式：singleTask 走这里，暂存后通知页面立刻取走（M185-05）
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    captureIntent(intent)
  }

  // 原生入口统一入口：ACTION_SEND 文本（截断 1 万字）与 note.route（compose / review / random）
  private fun captureIntent(intent: Intent?) {
    if (intent == null) return
    var captured = false
    val route = intent.getStringExtra(EXTRA_ROUTE)
    if (!route.isNullOrBlank()) {
      pendingRoute = route.trim()
      intent.removeExtra(EXTRA_ROUTE)
      captured = true
    }
    if (intent.action == Intent.ACTION_SEND && intent.type?.startsWith("text/") == true) {
      val raw = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.trim().orEmpty()
      if (raw.isNotEmpty()) {
        pendingShareText = if (raw.length > MAX_SHARE_CHARS) raw.substring(0, MAX_SHARE_CHARS) else raw
        intent.action = null
        captured = true
      }
    }
    if (captured) notifyNativeResume()
  }

  // 页面已加载时立刻回调；冷启时 WebView 还没建好，前端启动后会主动 take（M185-05）
  private fun notifyNativeResume() {
    val view = webViewRef ?: return
    view.post { view.evaluateJavascript("window.__noteNativeResume&&window.__noteNativeResume()", null) }
  }

  fun takePendingShareText(): String? {
    val text = pendingShareText
    pendingShareText = null
    return text
  }

  fun takePendingRoute(): String? {
    val route = pendingRoute
    pendingRoute = null
    return route
  }

  // 上次显式选择的主题（set_system_bars 落盘）；冷启在 Web 到达前就铺对底色 / 状态栏图标，消除白闪与深色错闪
  private fun savedDarkMode(): Boolean {
    val saved = getSharedPreferences(UI_PREFS, Context.MODE_PRIVATE).getString(KEY_THEME, null)
    if (saved == "dark") return true
    if (saved == "light") return false
    return (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
  }

  private fun bootBackground(dark: Boolean): Int = if (dark) DARK_BG else LIGHT_BG

  private fun persistTheme(dark: Boolean) {
    getSharedPreferences(UI_PREFS, Context.MODE_PRIVATE).edit()
      .putString(KEY_THEME, if (dark) "dark" else "light")
      .apply()
  }

  // 窗口 / WebView 底色一起切换：WebView 的底色会在页面首帧前透出，避免白闪
  fun applyBootBackground(dark: Boolean) {
    val bg = bootBackground(dark)
    window.decorView.setBackgroundColor(bg)
    webViewRef?.setBackgroundColor(bg)
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    controller.isAppearanceLightStatusBars = !dark
    controller.isAppearanceLightNavigationBars = !dark
  }

  fun syncSystemTheme(dark: Boolean) {
    persistTheme(dark)
    applyBootBackground(dark)
  }

  // wry 在 setWebView 时同步回调（早于 loadUrl），此时注册桥可让页面首帧就读到 insets
  @SuppressLint("JavascriptInterface")
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webViewRef = webView
    val setup = {
      // WebView 首帧前的默认底色：按上次主题预热，避免白闪 / 深色错闪（M186-01）
      webView.setBackgroundColor(bootBackground(savedDarkMode()))
      webView.addJavascriptInterface(InsetsBridge(), "__noteInsets")
      webView.addJavascriptInterface(NetworkBridge(), "__noteNetworkStatus")
      ViewCompat.setOnApplyWindowInsetsListener(webView) { view, windowInsets ->
        val bars = windowInsets.getInsets(
          WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
        )
        val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
        val density = view.resources.displayMetrics.density.takeIf { it > 0f } ?: 1f
        val nextTop = cssPx(bars.top, density)
        val nextRight = cssPx(bars.right, density)
        val nextBottom = cssPx(bars.bottom, density)
        val nextLeft = cssPx(bars.left, density)
        val nextKb = cssPx(ime.bottom, density)
        if (nextTop != insetTop || nextRight != insetRight || nextBottom != insetBottom ||
          nextLeft != insetLeft || nextKb != kbHeight) {
          insetTop = nextTop
          insetRight = nextRight
          insetBottom = nextBottom
          insetLeft = nextLeft
          kbHeight = nextKb
          scheduleInsetsPush(view as WebView)
        }
        windowInsets
      }
      ViewCompat.requestApplyInsets(webView)
    }
    if (Looper.myLooper() == Looper.getMainLooper()) {
      setup()
    } else {
      webView.post { setup() }
    }
  }

  private fun cssPx(physicalPx: Int, density: Float): Float =
    Math.round(physicalPx / density * 100f) / 100f

  // Android 15+ 强制 predictive back 默认会绕过 onBackPressed：清单设 enableOnBackInvokedCallback=false，
  // 手势 / 三键统一走这里；页面返回 'handled' 表示已收起一层，'exit' 才真正退出应用（M185-04）
  @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
  override fun onBackPressed() {
    val view = webViewRef
    if (view == null) {
      super.onBackPressed()
      return
    }
    view.evaluateJavascript(
      "(function(){try{return window.__noteHandleBack?window.__noteHandleBack():'exit'}catch(e){return 'exit'}})()"
    ) { raw ->
      val handled = raw != null && raw.trim().trim('"') == "handled"
      if (!handled) finish()
    }
  }

  // 键盘动画会连续派发 insets：按帧合并（postOnAnimation）后再写，且只写发生变化的 CSS 变量（M186-01）。
  // 不再 dispatch 回读事件：页面重载 / 旋转由 safeArea.ts 的 JS 桥回填，避免每帧两次全量写 5 个变量。
  private fun scheduleInsetsPush(webView: WebView) {
    if (pushScheduled) return
    pushScheduled = true
    webView.postOnAnimation {
      pushScheduled = false
      pushInsetsChanged(webView)
    }
  }

  private fun pushInsetsChanged(webView: WebView) {
    val top = insetTop
    val right = insetRight
    val bottom = insetBottom
    val left = insetLeft
    val kb = kbHeight
    val changes = ArrayList<Pair<String, Float>>(5)
    if (top != pushedTop) changes.add("--inset-top" to top)
    if (right != pushedRight) changes.add("--inset-right" to right)
    if (bottom != pushedBottom) changes.add("--inset-bottom" to bottom)
    if (left != pushedLeft) changes.add("--inset-left" to left)
    if (kb != pushedKb) changes.add("--kb-h" to kb)
    if (changes.isEmpty()) return
    pushedTop = top
    pushedRight = right
    pushedBottom = bottom
    pushedLeft = left
    pushedKb = kb
    val js = buildString {
      append("(function(){var s=document.documentElement.style;")
      for ((name, value) in changes) {
        append("s.setProperty('").append(name).append("','").append(value).append("px');")
      }
      append("})()")
    }
    webView.evaluateJavascript(js, null)
  }

  private inner class InsetsBridge {
    @JavascriptInterface
    fun get(): String {
      val json = JSONObject()
      json.put("top", insetTop.toDouble())
      json.put("right", insetRight.toDouble())
      json.put("bottom", insetBottom.toDouble())
      json.put("left", insetLeft.toDouble())
      json.put("kb", kbHeight.toDouble())
      return json.toString()
    }
  }

  // 初始网络状态查询桥（M196-01）：前端 useSync 启动时优先读它，而不是 WebView 的 navigator.onLine
  private inner class NetworkBridge {
    @JavascriptInterface
    fun isOnline(): Boolean = isNetworkOnline()
  }
}

@InvokeArg
class SaveBackupArgs {
  lateinit var filename: String
  lateinit var base64: String
}

/**
 * 移动壳原生插件（Tauri 移动插件，identifier com.note.mobile / 类名 NoteStoragePlugin，Rust 侧
 * `register_android_plugin` 注册；C2 的系统栏与触感命令也挂在这里）：导出备份落 MediaStore。
 */
@InvokeArg
class SetSystemBarsArgs {
  lateinit var theme: String
}

@InvokeArg
class HapticArgs {
  lateinit var kind: String
}

@InvokeArg
class OpenUrlArgs {
  lateinit var url: String
}

@InvokeArg
class ReminderArgs {
  var enabled: Boolean = false
  var hour: Int = 21
  var minute: Int = 0
  var title: String = ""
  var body: String = ""
  var channelName: String = ""
}

@TauriPlugin
class NoteStoragePlugin(private val activity: Activity) : Plugin(activity) {
  companion object {
    private const val UI_PREFS = "note_ui"
    private const val KEY_NOTIF_ASKED = "notifAsked"
    private const val REQUEST_NOTIFICATIONS = 4001
  }
  // 状态栏 / 导航栏图标亮暗与容器底色跟随主题（M185-04）
  @Command
  fun setSystemBars(invoke: Invoke) {
    try {
      val args = invoke.parseArgs(SetSystemBarsArgs::class.java)
      val dark = args.theme == "dark"
      activity.runOnUiThread {
        (activity as? MainActivity)?.syncSystemTheme(dark) ?: run {
          val window = activity.window
          val controller = WindowCompat.getInsetsController(window, window.decorView)
          controller.isAppearanceLightStatusBars = !dark
          controller.isAppearanceLightNavigationBars = !dark
          window.decorView.setBackgroundColor(if (dark) 0xFF141210.toInt() else 0xFFFAF8F3.toInt())
        }
      }
      invoke.resolve()
    } catch (e: Exception) {
      invoke.reject(e.message ?: "设置系统栏失败", e)
    }
  }

  // 触感反馈：发送 / 保存 impact，切换 selection，撤销 / 危险操作 warning（M185-04）
  @Command
  fun haptic(invoke: Invoke) {
    try {
      val args = invoke.parseArgs(HapticArgs::class.java)
      val feedback = when (args.kind) {
        "impact" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY
        "warning" -> HapticFeedbackConstants.LONG_PRESS
        else -> HapticFeedbackConstants.KEYBOARD_TAP
      }
      activity.runOnUiThread { activity.window.decorView.performHapticFeedback(feedback) }
      invoke.resolve()
    } catch (e: Exception) {
      invoke.reject(e.message ?: "触感反馈失败", e)
    }
  }

  // 分享文本（ACTION_SEND）：取一次即清空（M185-05）
  @Command
  fun takeShareIntent(invoke: Invoke) {
    try {
      val result = JSObject()
      result.put("text", (activity as? MainActivity)?.takePendingShareText() ?: "")
      invoke.resolve(result)
    } catch (e: Exception) {
      invoke.reject(e.message ?: "读取分享内容失败", e)
    }
  }

  // 启动路由（快捷方式 / 通知点按）：取一次即清空（M185-05）
  @Command
  fun takeLaunchRoute(invoke: Invoke) {
    try {
      val result = JSObject()
      result.put("route", (activity as? MainActivity)?.takePendingRoute() ?: "")
      invoke.resolve(result)
    } catch (e: Exception) {
      invoke.reject(e.message ?: "读取启动入口失败", e)
    }
  }

  // 打开 https 外链（Rust open_url 已做白名单；这里再校验一次，交给系统浏览器）（M185-05）
  @Command
  fun openUrl(invoke: Invoke) {
    try {
      val args = invoke.parseArgs(OpenUrlArgs::class.java)
      val url = args.url
      if (!url.startsWith("https://") || url.any { it.isWhitespace() }) {
        invoke.reject("只允许打开 https 链接", IllegalArgumentException("url"))
        return
      }
      activity.runOnUiThread {
        try {
          activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
          invoke.resolve()
        } catch (e: Exception) {
          invoke.reject(e.message ?: "没有可打开链接的应用", e)
        }
      }
    } catch (e: Exception) {
      invoke.reject(e.message ?: "打开链接失败", e)
    }
  }

  private fun notificationState(): String {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return "granted"
    val granted = activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    if (granted) return "granted"
    val asked = activity.getSharedPreferences(UI_PREFS, Context.MODE_PRIVATE).getBoolean(KEY_NOTIF_ASKED, false)
    return if (asked) "denied" else "default"
  }

  // 查询通知权限（Android 13+）：granted / denied / default（还没问过）（M185-05）
  @Command
  fun notificationPermission(invoke: Invoke) {
    val result = JSObject()
    result.put("state", notificationState())
    invoke.resolve(result)
  }

  // 请求通知权限：系统弹窗异步返回，页面回到前台后再查一次状态（M185-05）
  @Command
  fun requestNotificationPermission(invoke: Invoke) {
    try {
      val stateBefore = notificationState()
      activity.runOnUiThread {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
          activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
          activity.getSharedPreferences(UI_PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_NOTIF_ASKED, true).apply()
          ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST_NOTIFICATIONS)
        }
      }
      val result = JSObject()
      result.put("state", stateBefore)
      invoke.resolve(result)
    } catch (e: Exception) {
      invoke.reject(e.message ?: "请求通知权限失败", e)
    }
  }

  // 每日回顾本地通知：写偏好 + 建渠道 + 排下一次闹钟；关闭时撤闹钟并清掉已显示的通知（M185-05）
  @Command
  fun scheduleReviewReminder(invoke: Invoke) {
    try {
      val args = invoke.parseArgs(ReminderArgs::class.java)
      val ctx = activity.applicationContext
      val hour = args.hour.coerceIn(0, 23)
      val minute = args.minute.coerceIn(0, 59)
      ReviewReminderReceiver.prefs(ctx).edit()
        .putBoolean("enabled", args.enabled)
        .putInt("hour", hour)
        .putInt("minute", minute)
        .putString("title", args.title)
        .putString("body", args.body)
        .putString("channelName", args.channelName)
        .apply()
      val manager = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      if (args.enabled) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          val name = args.channelName.ifBlank { "每日回顾" }
          manager?.createNotificationChannel(
            NotificationChannel(ReviewReminderReceiver.CHANNEL_ID, name, NotificationManager.IMPORTANCE_DEFAULT)
          )
        }
        ReviewReminderReceiver.schedule(ctx, hour, minute)
      } else {
        ReviewReminderReceiver.cancel(ctx)
        manager?.cancel(ReviewReminderReceiver.NOTIFICATION_ID)
      }
      invoke.resolve()
    } catch (e: Exception) {
      invoke.reject(e.message ?: "设置回顾提醒失败", e)
    }
  }

  @Command
  fun saveBackup(invoke: Invoke) {
    try {
      val args = invoke.parseArgs(SaveBackupArgs::class.java)
      val bytes = Base64.getDecoder().decode(args.base64)
      val path = writeToDownloads(args.filename, bytes)
      val result = JSObject()
      result.put("path", path)
      invoke.resolve(result)
    } catch (e: Exception) {
      invoke.reject(e.message ?: "保存失败", e)
    }
  }

  // 去掉路径分隔符与控制字符，只保留安全文件名（与 Rust safe_backup_file_name 同口径兜底）
  private fun sanitizeFileName(raw: String): String {
    val base = raw.substringAfterLast('/').substringAfterLast('\\').trim()
    val cleaned = base.filter { it.code >= 32 && it != '/' && it != '\\' }
    return cleaned.ifEmpty { "note-backup.zip" }
  }

  private fun mimeTypeOf(fileName: String): String =
    when {
      fileName.endsWith(".zip", ignoreCase = true) -> "application/zip"
      fileName.endsWith(".md", ignoreCase = true) -> "text/markdown"
      else -> "application/octet-stream"
    }

  private fun writeToDownloads(rawName: String, bytes: ByteArray): String {
    val fileName = sanitizeFileName(rawName)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      return writeToMediaStore(fileName, bytes)
    }
    // Android 8/9（minSdk 26）：没开分区存储，写应用专属下载目录免存储权限
    val baseDir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
      ?: throw IllegalStateException("找不到可写的导出目录")
    val dir = File(baseDir, "note")
    if (!dir.exists() && !dir.mkdirs()) throw IllegalStateException("无法创建导出目录")
    var target = File(dir, fileName)
    if (target.exists()) {
      val dot = fileName.lastIndexOf('.')
      val stem = if (dot > 0) fileName.substring(0, dot) else fileName
      val ext = if (dot > 0) fileName.substring(dot) else ""
      var n = 1
      while (target.exists()) {
        target = File(dir, "$stem-$n$ext")
        n += 1
      }
    }
    target.writeBytes(bytes)
    return target.absolutePath
  }

  // Android 10+ 写 MediaStore.Downloads 的 note/ 目录（免存储权限），返回「Download/note/实际文件名」
  @RequiresApi(Build.VERSION_CODES.Q)
  private fun writeToMediaStore(fileName: String, bytes: ByteArray): String {
    val resolver = activity.applicationContext.contentResolver
    val values = ContentValues().apply {
      put(MediaStore.Downloads.DISPLAY_NAME, fileName)
      put(MediaStore.Downloads.MIME_TYPE, mimeTypeOf(fileName))
      put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/note")
      put(MediaStore.Downloads.IS_PENDING, 1)
    }
    val collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
    val uri: Uri = resolver.insert(collection, values) ?: throw IllegalStateException("无法创建下载文件")
    try {
      val out = resolver.openOutputStream(uri) ?: throw IllegalStateException("无法写入下载文件")
      out.use { it.write(bytes) }
      val done = ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }
      resolver.update(uri, done, null, null)
    } catch (e: Exception) {
      resolver.delete(uri, null, null)
      throw e
    }
    var actual = fileName
    resolver.query(uri, arrayOf(MediaStore.Downloads.DISPLAY_NAME), null, null, null)?.use { cursor ->
      if (cursor.moveToFirst()) {
        cursor.getString(0)?.takeIf { it.isNotEmpty() }?.let { actual = it }
      }
    }
    return "${Environment.DIRECTORY_DOWNLOADS}/note/$actual"
  }
}
