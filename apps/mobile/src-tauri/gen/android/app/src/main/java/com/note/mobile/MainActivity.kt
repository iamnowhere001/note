package com.note.mobile

import android.annotation.SuppressLint
import android.os.Bundle
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject

class MainActivity : TauriActivity() {
  // 当前安全区与输入法高度（CSS px）；由 insets 监听在 UI 线程写入、JS 桥线程读取（M185-02）
  @Volatile private var insetTop: Float = 0f
  @Volatile private var insetRight: Float = 0f
  @Volatile private var insetBottom: Float = 0f
  @Volatile private var insetLeft: Float = 0f
  @Volatile private var kbHeight: Float = 0f

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  // wry 在 setWebView 时同步回调（早于 loadUrl），此时注册桥可让页面首帧就读到 insets
  @SuppressLint("JavascriptInterface")
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    val setup = {
      webView.addJavascriptInterface(InsetsBridge(), "__noteInsets")
      ViewCompat.setOnApplyWindowInsetsListener(webView) { view, windowInsets ->
        val bars = windowInsets.getInsets(
          WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
        )
        val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
        val density = view.resources.displayMetrics.density.takeIf { it > 0f } ?: 1f
        insetTop = cssPx(bars.top, density)
        insetRight = cssPx(bars.right, density)
        insetBottom = cssPx(bars.bottom, density)
        insetLeft = cssPx(bars.left, density)
        kbHeight = cssPx(ime.bottom, density)
        pushInsets(view as WebView)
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

  // 把 insets 写入 html 根元素行内 CSS 变量，并广播事件；页面重载后由 safeArea.ts 通过 JS 桥回填
  private fun pushInsets(webView: WebView) {
    val js = buildString {
      append("(function(){var s=document.documentElement.style;")
      append("s.setProperty('--inset-top','").append(insetTop).append("px');")
      append("s.setProperty('--inset-right','").append(insetRight).append("px');")
      append("s.setProperty('--inset-bottom','").append(insetBottom).append("px');")
      append("s.setProperty('--inset-left','").append(insetLeft).append("px');")
      append("s.setProperty('--kb-h','").append(kbHeight).append("px');")
      append("window.dispatchEvent(new CustomEvent('note:insets'));")
      append("})()")
    }
    webView.post { webView.evaluateJavascript(js, null) }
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
}
