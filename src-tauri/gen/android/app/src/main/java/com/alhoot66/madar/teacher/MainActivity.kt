package com.alhoot66.madar.teacher

import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

// تطبيق «مدار للمعلمين» على أندرويد: نفس صفحات برنامج المعلمين داخل WebView.
// إضافات الجوال هنا فقط:
// - لا تغطي الصفحة شريط الساعة ولا أزرار الجوال ولا لوحة المفاتيح.
// - MadarAndroid.keepScreenOn: يبقي الشاشة مضاءة ما دام «جرس الفصل» يعمل، حتى يرنّ في وقته.
// - MadarAndroid.openExternal: يفتح روابط واتساب والاتصال في تطبيقاتها.
class MainActivity : TauriActivity() {
  private val brand = Color.parseColor("#1b4843")

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    window.decorView.setBackgroundColor(brand)
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = false
      isAppearanceLightNavigationBars = false
    }
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { v, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
      )
      v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
      WindowInsetsCompat.CONSUMED
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    webView.addJavascriptInterface(Bridge(), "MadarAndroid")
  }

  inner class Bridge {
    @JavascriptInterface
    fun keepScreenOn(on: Boolean) {
      runOnUiThread {
        if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
      }
    }

    @JavascriptInterface
    fun openExternal(url: String) {
      val uri = Uri.parse(url)
      if (uri.scheme !in setOf("https", "http", "tel", "sms", "mailto", "whatsapp")) return
      runOnUiThread {
        try {
          startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: Exception) {
        }
      }
    }
  }
}
