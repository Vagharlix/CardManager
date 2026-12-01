package app.cardmanager.cardscanner

import android.app.Activity
import android.graphics.BitmapFactory
import android.util.Base64
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions
import com.google.mlkit.vision.text.japanese.JapaneseTextRecognizerOptions
import com.google.mlkit.vision.text.korean.KoreanTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions

@InvokeArg
class RecognizeArgs {
    // image JPEG/PNG encodée en base64 (sans préfixe data:)
    var image: String = ""
    // écriture à lire : latin (défaut), japanese, korean, chinese. Les
    // modèles japonais, coréen et chinois lisent aussi le latin.
    var script: String? = null
}

// Reconnaissance de texte sur une image capturée par le front (caméra de la
// WebView). Renvoie les lignes lues avec leur position, pour que le front
// identifie la carte (code d'impression, numéro, nom).
@TauriPlugin
class CardScannerPlugin(private val activity: Activity) : Plugin(activity) {
    // un client par écriture, créé à sa première image (modèles embarqués)
    private val recognizers = mutableMapOf<String, TextRecognizer>()

    private fun recognizer(script: String): TextRecognizer = synchronized(recognizers) {
        recognizers.getOrPut(script) {
            when (script) {
                "japanese" -> TextRecognition.getClient(JapaneseTextRecognizerOptions.Builder().build())
                "korean" -> TextRecognition.getClient(KoreanTextRecognizerOptions.Builder().build())
                "chinese" -> TextRecognition.getClient(ChineseTextRecognizerOptions.Builder().build())
                else -> TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
            }
        }
    }

    @Command
    fun recognize(invoke: Invoke) {
        val args = invoke.parseArgs(RecognizeArgs::class.java)
        val script = when (args.script) {
            "japanese", "korean", "chinese" -> args.script!!
            else -> "latin"
        }
        val bytes = try {
            Base64.decode(args.image, Base64.DEFAULT)
        } catch (e: IllegalArgumentException) {
            invoke.reject("invalid image")
            return
        }
        val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        if (bitmap == null) {
            invoke.reject("invalid image")
            return
        }

        recognizer(script).process(InputImage.fromBitmap(bitmap, 0))
            .addOnSuccessListener { text ->
                val lines = JSArray()
                for (block in text.textBlocks) {
                    for (line in block.lines) {
                        val o = JSObject()
                        o.put("text", line.text)
                        line.boundingBox?.let {
                            o.put("x", it.left)
                            o.put("y", it.top)
                            o.put("w", it.width())
                            o.put("h", it.height())
                        }
                        lines.put(o)
                    }
                }
                val res = JSObject()
                res.put("lines", lines)
                res.put("width", bitmap.width)
                res.put("height", bitmap.height)
                res.put("script", script)
                invoke.resolve(res)
            }
            .addOnFailureListener { e ->
                invoke.reject(e.message ?: "recognition failed")
            }
    }
}
