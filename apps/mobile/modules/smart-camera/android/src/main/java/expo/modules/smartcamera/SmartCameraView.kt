package expo.modules.smartcamera

import android.annotation.SuppressLint
import android.content.Context
import android.net.Uri
import android.os.SystemClock
import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.UseCase
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.Face
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetector
import com.google.mlkit.vision.face.FaceDetectorOptions
import com.google.mlkit.vision.pose.Pose
import com.google.mlkit.vision.pose.PoseDetection
import com.google.mlkit.vision.pose.PoseDetector
import com.google.mlkit.vision.pose.defaults.PoseDetectorOptions
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.Promise
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.io.File
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.min

/** Como mucho unos 15 cuadros por segundo analizados: suficiente y cuida la batería en celulares sencillos. */
private const val MIN_FRAME_MS = 66L

/** Fotos de unos 3 megapíxeles: sobra para el personaje y no llena la memoria. */
private val PHOTO_SIZE = Size(1920, 1440)

/** Cámara encendida: cuál y si está lista para fotos. */
private data class Setup(val front: Boolean, val photo: Boolean)

/** Medidas del cuadro analizado, ya girado como se ve en pantalla. */
private class FrameInfo(val width: Float, val height: Float, val light: Double, val mirrored: Boolean) {
  /** x en 0..1 como se ve en pantalla (la cámara frontal se ve como un espejo). */
  fun x(px: Float) = (if (mirrored) 1f - px / width else px / width).toDouble()
  fun y(py: Float) = (py / height).toDouble()
  fun base() = mutableMapOf<String, Any>("width" to width.toDouble(), "height" to height.toDouble(), "light" to light)
}

@SuppressLint("ViewConstructor")
class SmartCameraView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  // La vista previa de CameraX es una vista nativa hija: necesita que Android la mida y la acomode.
  override val shouldUseAndroidLayout = true

  private val onPose by EventDispatcher<Map<String, Any>>()
  private val onFace by EventDispatcher<Map<String, Any>>()
  private val onCameraError by EventDispatcher<Map<String, Any>>()

  // Props (las lee el hilo de análisis).
  @Volatile var active = false
  @Volatile var front = true
  @Volatile var detectFace = false
  var photo = false

  private val preview = PreviewView(context).apply {
    scaleType = PreviewView.ScaleType.FILL_CENTER
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
  }
  private val analyzer: ExecutorService = Executors.newSingleThreadExecutor()
  private val main = ContextCompat.getMainExecutor(context)
  private var provider: ProcessCameraProvider? = null
  private var imageCapture: ImageCapture? = null
  private var setup: Setup? = null
  private var lastFrame = 0L

  // Cada detector se crea la primera vez que hace falta.
  private val poses: PoseDetector by lazy {
    PoseDetection.getClient(PoseDetectorOptions.Builder().setDetectorMode(PoseDetectorOptions.STREAM_MODE).build())
  }
  private val faces: FaceDetector by lazy {
    FaceDetection.getClient(
      FaceDetectorOptions.Builder()
        .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
        .setClassificationMode(FaceDetectorOptions.CLASSIFICATION_MODE_ALL) // ojos abiertos
        .setMinFaceSize(0.15f)
        .build()
    )
  }
  private var posesUsed = false
  private var facesUsed = false

  init {
    addView(preview, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  /** Enciende, apaga o cambia de cámara si las props lo piden. */
  fun update() {
    val want = if (active) Setup(front, photo) else null
    if (want == setup) return
    setup = want
    if (want == null) provider?.unbindAll() else bind(want)
  }

  private fun bind(want: Setup) {
    val owner = appContext.currentActivity as? LifecycleOwner ?: return fail("sin-actividad")
    val future = ProcessCameraProvider.getInstance(context)
    future.addListener({
      try {
        val cameras = future.get()
        provider = cameras
        if (setup != want) return@addListener // cambió mientras se abría
        val useCases = mutableListOf<UseCase>(
          Preview.Builder().build().also { it.surfaceProvider = preview.surfaceProvider },
          ImageAnalysis.Builder()
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
            .build()
            .also { it.setAnalyzer(analyzer, ::analyze) },
        )
        imageCapture = if (want.photo) {
          ImageCapture.Builder()
            .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
            .setResolutionSelector(
              ResolutionSelector.Builder()
                .setResolutionStrategy(ResolutionStrategy(PHOTO_SIZE, ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
                .build()
            )
            .build()
            .also { useCases += it }
        } else {
          null
        }
        val selector = if (want.front) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
        cameras.unbindAll()
        cameras.bindToLifecycle(owner, selector, *useCases.toTypedArray())
      } catch (e: Exception) {
        setup = null
        fail(e.javaClass.simpleName)
      }
    }, main)
  }

  @androidx.annotation.OptIn(ExperimentalGetImage::class)
  private fun analyze(frame: ImageProxy) {
    val image = frame.image
    val now = SystemClock.uptimeMillis()
    if (image == null || !active || now - lastFrame < MIN_FRAME_MS) {
      frame.close()
      return
    }
    lastFrame = now
    val rotation = frame.imageInfo.rotationDegrees
    val (width, height) = if (rotation % 180 == 0) frame.width to frame.height else frame.height to frame.width
    val info = FrameInfo(width.toFloat(), height.toFloat(), meanLight(frame), front)
    val input = InputImage.fromMediaImage(image, rotation)
    if (detectFace) {
      facesUsed = true
      faces.process(input)
        .addOnSuccessListener { found -> onFace(faceEvent(found, info)) }
        .addOnCompleteListener { frame.close() }
    } else {
      posesUsed = true
      poses.process(input)
        .addOnSuccessListener { pose -> onPose(poseEvent(pose, info)) }
        .addOnCompleteListener { frame.close() }
    }
  }

  /** Los 33 puntos del cuerpo en 0..1, como se ven en pantalla. */
  private fun poseEvent(pose: Pose, info: FrameInfo) = info.base().apply {
    put("landmarks", pose.allPoseLandmarks.map { lm ->
      mapOf(
        "type" to lm.landmarkType,
        "x" to info.x(lm.position.x),
        "y" to info.y(lm.position.y),
        "v" to lm.inFrameLikelihood.toDouble(),
      )
    })
  }

  /** La cara más grande (la de quien se toma la foto) y cuántas hay. */
  private fun faceEvent(found: List<Face>, info: FrameInfo) = info.base().apply {
    put("faces", found.size)
    val face = found.maxByOrNull { it.boundingBox.width() } ?: return@apply
    val box = face.boundingBox
    // En espejo, el borde izquierdo en pantalla es el derecho del cuadro.
    val left = info.x(if (info.mirrored) box.right.toFloat() else box.left.toFloat())
    val eyes = listOfNotNull(face.leftEyeOpenProbability, face.rightEyeOpenProbability)
    put("face", mapOf(
      "x" to left,
      "y" to info.y(box.top.toFloat()),
      "w" to box.width() / info.width.toDouble(),
      "h" to box.height() / info.height.toDouble(),
      "yaw" to face.headEulerAngleY.toDouble(),
      "roll" to face.headEulerAngleZ.toDouble(),
      // -1: no se pudo saber.
      "eyesOpen" to (if (eyes.size == 2) min(eyes[0], eyes[1]).toDouble() else -1.0),
    ))
  }

  /** Toma una foto en la caché de la app; la app la borra apenas la usa. */
  fun capture(promise: Promise) {
    val shot = imageCapture ?: return promise.reject("NOT_READY", "La cámara no está lista para fotos.", null)
    val file = File(context.cacheDir, "foto-${System.currentTimeMillis()}.jpg")
    shot.takePicture(
      ImageCapture.OutputFileOptions.Builder(file).build(),
      main,
      object : ImageCapture.OnImageSavedCallback {
        override fun onImageSaved(output: ImageCapture.OutputFileResults) {
          promise.resolve(Uri.fromFile(file).toString())
        }

        override fun onError(e: ImageCaptureException) {
          file.delete()
          promise.reject("CAPTURE_FAILED", e.message ?: "No se pudo tomar la foto.", e)
        }
      },
    )
  }

  private fun fail(reason: String) {
    onCameraError(mapOf("reason" to reason))
  }

  fun release() {
    active = false
    setup = null
    provider?.unbindAll()
    analyzer.shutdown()
    if (posesUsed) poses.close()
    if (facesUsed) faces.close()
  }
}

/** Brillo promedio del cuadro (0 oscuro, 1 blanco), mirando 1 de cada 64 píxeles del canal Y. */
private fun meanLight(frame: ImageProxy): Double {
  val plane = frame.planes[0]
  val buffer = plane.buffer
  var sum = 0L
  var count = 0
  for (y in 0 until frame.height step 8) {
    val row = y * plane.rowStride
    for (x in 0 until frame.width step 8) {
      sum += buffer.get(row + x * plane.pixelStride).toInt() and 0xFF
      count++
    }
  }
  return if (count == 0) 0.0 else sum / (count * 255.0)
}
