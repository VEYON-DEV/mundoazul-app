package expo.modules.smartcamera

import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Cámara que mira en el celular: la pose del cuerpo (33 puntos) o la cara, y
 * cuánta luz hay, con ML Kit. Los cuadros nunca se guardan ni se envían; solo
 * se guarda la foto que la persona decide tomar (y la app la borra al usarla).
 */
class SmartCameraModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SmartCamera")

    View(SmartCameraView::class) {
      Events("onPose", "onFace", "onCameraError")

      /** Solo enciende la cámara mientras hace falta (ahorra batería y es más privado). */
      Prop("active") { view: SmartCameraView, on: Boolean -> view.active = on }

      /** "front" (como un espejo) o "back". */
      Prop("facing") { view: SmartCameraView, facing: String -> view.front = facing != "back" }

      /** "pose" o "face": qué busca en cada cuadro. */
      Prop("detect") { view: SmartCameraView, detect: String -> view.detectFace = detect == "face" }

      /** Prepara la cámara para tomar fotos con capture(). */
      Prop("photo") { view: SmartCameraView, on: Boolean -> view.photo = on }

      // Se enciende o cambia de cámara una sola vez, con todas las props ya puestas.
      OnViewDidUpdateProps { view: SmartCameraView -> view.update() }

      /** Toma una foto y devuelve su dirección (file://) en la caché de la app. */
      AsyncFunction("capture") { view: SmartCameraView, promise: Promise -> view.capture(promise) }

      OnViewDestroys { view: SmartCameraView -> view.release() }
    }
  }
}
