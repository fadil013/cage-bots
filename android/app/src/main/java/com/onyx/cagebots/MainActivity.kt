package com.onyx.cagebots

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/** Hosts the offline HTML5 game full screen. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    @Volatile private var insetTop = 0
    @Volatile private var insetBottom = 0
    @Volatile private var insetLeft = 0
    @Volatile private var insetRight = 0

    /** Saved game, committed to disk before returning so a killed app never loses progress. */
    private inner class Store {
        private val prefs = getSharedPreferences("save", MODE_PRIVATE)
        @JavascriptInterface fun load(): String = prefs.getString("game", "") ?: ""
        @JavascriptInterface fun save(json: String) { prefs.edit().putString("game", json).commit() }
    }

    /** Safe area in CSS pixels. */
    private inner class Insets {
        @JavascriptInterface fun top(): Int = insetTop
        @JavascriptInterface fun bottom(): Int = insetBottom
        @JavascriptInterface fun left(): Int = insetLeft
        @JavascriptInterface fun right(): Int = insetRight
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (BuildConfig.QA) WebView.setWebContentsDebuggingEnabled(true)
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.settings.allowFileAccess = true
        web.settings.textZoom = 100 // a large system font must not break the layout
        web.setBackgroundColor(0xFF04060C.toInt())
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.isVerticalScrollBarEnabled = false
        web.isHorizontalScrollBarEnabled = false
        web.webViewClient = WebViewClient()
        setContentView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        // the game paints the whole screen, camera area included, and keeps its buttons inside the insets
        if (Build.VERSION.SDK_INT >= 28) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        web.addJavascriptInterface(Insets(), "AndroidInsets")
        web.addJavascriptInterface(Store(), "AndroidStore")
        ViewCompat.setOnApplyWindowInsetsListener(web) { _, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val d = resources.displayMetrics.density
            insetTop = (b.top / d).toInt()
            insetBottom = (b.bottom / d).toInt()
            insetLeft = (b.left / d).toInt()
            insetRight = (b.right / d).toInt()
            web.evaluateJavascript("window.applyInsets&&applyInsets()", null)
            insets
        }
        hideSystemBars()
        web.loadUrl("file:///android_asset/index.html")
    }

    private fun hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val c = WindowInsetsControllerCompat(window, window.decorView)
        c.hide(WindowInsetsCompat.Type.systemBars())
        c.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    @Deprecated("Used while predictive back is switched off in the manifest")
    override fun onBackPressed() {
        web.evaluateJavascript("window.onBack?onBack():false") { handled ->
            if (handled != "true") finish()
        }
    }

    override fun onPause() {
        super.onPause()
        web.onPause()
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }
}
