package com.rx.sw

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import java.io.InputStream
import androidx.core.content.ContextCompat
import android.app.NotificationChannel
import android.app.NotificationManager
import com.google.firebase.messaging.FirebaseMessaging

class MainActivity : ComponentActivity() {
    private var webView: WebView? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private val localHost = "appassets.androidplatform.net"

    private val fileChooserLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode == RESULT_OK) {
            val data = result.data?.data
            if (data != null) {
                filePathCallback?.onReceiveValue(arrayOf(data))
            } else {
                filePathCallback?.onReceiveValue(null)
            }
        } else {
            filePathCallback?.onReceiveValue(null)
        }
        filePathCallback = null
    }

    private val requestPermissionLauncher = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            requestPermissionLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                "schuppen_alerts",
                "Schuppen-Alarme",
                NotificationManager.IMPORTANCE_HIGH
            )
            val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            notificationManager.createNotificationChannel(channel)
        }

        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissionLauncher.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
        }

        FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
            val prefs = getSharedPreferences("schuppen_prefs", Context.MODE_PRIVATE)
            prefs.edit().putString("fcm_token", token).apply()
            
            webView?.post {
                webView?.evaluateJavascript("window.onNativeFcmToken && window.onNativeFcmToken('$token')", null)
            }
        }

        // Versuche Farben sicher zu setzen, falls das API-Level oder OEM es nicht unterstützt
        try {
            window.statusBarColor = Color.parseColor("#0C0E12")
            window.navigationBarColor = Color.parseColor("#0C0E12")
        } catch (e: Throwable) {
            // Ignorieren
        }

        try {
            webView = WebView(this).apply {
                setBackgroundColor(Color.parseColor("#0C0E12"))
                clearCache(true)

                settings.apply {
                    cacheMode = WebSettings.LOAD_DEFAULT
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    allowFileAccess = true
                    allowContentAccess = true
                    mediaPlaybackRequiresUserGesture = false
                    setGeolocationEnabled(true)

                    try {
                        @Suppress("DEPRECATION")
                        databaseEnabled = true
                    } catch (e: Throwable) { }
                }

                addJavascriptInterface(AndroidBridge(this@MainActivity), "AndroidBridge")

                webViewClient = object : WebViewClient() {
                    override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                        val url = request?.url ?: return super.shouldInterceptRequest(view, request)
                        
                        if (url.host == localHost && url.path?.startsWith("/assets/") == true) {
                            val filePath = url.path?.substringAfter("/assets/")?.substringBefore("?") ?: return super.shouldInterceptRequest(view, request)
                            return try {
                                val mimeType = when {
                                    filePath.endsWith(".html") -> "text/html"
                                    filePath.endsWith(".css") -> "text/css"
                                    filePath.endsWith(".js") -> "application/javascript"
                                    filePath.endsWith(".json") -> "application/json"
                                    filePath.endsWith(".png") -> "image/png"
                                    filePath.endsWith(".jpg") || filePath.endsWith(".jpeg") -> "image/jpeg"
                                    filePath.endsWith(".svg") -> "image/svg+xml"
                                    else -> "application/octet-stream"
                                }
                                val inputStream: InputStream = context.assets.open(filePath)
                                WebResourceResponse(mimeType, "UTF-8", inputStream)
                            } catch (e: Throwable) {
                                null
                            }
                        }
                        return super.shouldInterceptRequest(view, request)
                    }

                    override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                        val url = request?.url?.toString() ?: return false
                        if (request.url?.host == localHost) return false
                        
                        return try {
                            val intent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME)
                            startActivity(intent)
                            true
                        } catch (e: Throwable) {
                            try {
                                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                                true
                            } catch (e2: Throwable) {
                                false
                            }
                        }
                    }
                }

                webChromeClient = object : WebChromeClient() {
                    override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback?) {
                        callback?.invoke(origin, true, false)
                    }

                    override fun onShowFileChooser(
                        webView: WebView?,
                        filePathCallback: ValueCallback<Array<Uri>>?,
                        fileChooserParams: FileChooserParams?
                    ): Boolean {
                        this@MainActivity.filePathCallback?.onReceiveValue(null)
                        this@MainActivity.filePathCallback = filePathCallback
                        
                        try {
                            val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type = "image/*"
                            }
                            fileChooserLauncher.launch(intent)
                            return true
                        } catch (e: Throwable) {
                            this@MainActivity.filePathCallback?.onReceiveValue(null)
                            this@MainActivity.filePathCallback = null
                            return false
                        }
                    }
                }
            }

            setContentView(webView)
            webView?.loadUrl("https://appassets.androidplatform.net/assets/index.html")

            onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (webView?.canGoBack() == true) {
                        webView?.goBack()
                    } else {
                        finish()
                    }
                }
            })
        } catch (e: Throwable) {
            // FALLBACK BEI ABSTURZ: Kompletten Stacktrace anzeigen statt App crashen zu lassen
            val errorText = TextView(this).apply {
                text = "Crash beim Starten der WebView:\n\n${e.stackTraceToString()}"
                setTextColor(Color.WHITE)
                setBackgroundColor(Color.parseColor("#0C0E12"))
                setPadding(32, 32, 32, 32)
            }
            setContentView(errorText)
        }
    }
}

class AndroidBridge(private val context: Context) {
    @JavascriptInterface
    fun getFcmToken(): String {
        val prefs = context.getSharedPreferences("schuppen_prefs", Context.MODE_PRIVATE)
        return prefs.getString("fcm_token", "") ?: ""
    }

    @JavascriptInterface
    fun vibrate(ms: Long) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vibratorManager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                val vibrator = vibratorManager.defaultVibrator
                vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
                } else {
                    @Suppress("DEPRECATION")
                    vibrator.vibrate(ms)
                }
            }
        } catch (e: Throwable) { }
    }

    @JavascriptInterface
    fun shareText(text: String) {
        try {
            val sendIntent = Intent().apply {
                action = Intent.ACTION_SEND
                putExtra(Intent.EXTRA_TEXT, text)
                type = "text/plain"
            }
            context.startActivity(Intent.createChooser(sendIntent, "Teilen via..."))
        } catch (e: Throwable) { }
    }
}