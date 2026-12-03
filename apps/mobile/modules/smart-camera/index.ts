import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { type ComponentType, type Ref } from 'react';
import { PermissionsAndroid, Platform, type ViewProps } from 'react-native';

/*
 * Cámara que mira en el celular (módulo propio, solo Android): la pose del
 * cuerpo o la cara, y cuánta luz hay. Los cuadros no se guardan ni se envían;
 * solo la foto que la persona decide tomar con capture().
 */

/** Medidas comunes de cada cuadro analizado. */
interface FrameEvent {
  /** Medidas del cuadro (para dibujar encima de la vista, que lo recorta al centro). */
  width: number;
  height: number;
  /** Brillo promedio: 0 oscuro, 1 blanco. */
  light: number;
}

/** Un punto del cuerpo, en 0..1 como se ve en pantalla (la cámara frontal, en espejo). */
export interface Landmark {
  /** Número del punto (ML Kit / MediaPipe: 0 nariz, 11-12 hombros, 23-24 caderas…). */
  type: number;
  x: number;
  y: number;
  /** Qué tan seguro está de que el punto está en el cuadro (0..1). */
  v: number;
}

export interface PoseEvent extends FrameEvent {
  landmarks: Landmark[];
}

/** La cara más grande del cuadro, en 0..1 como se ve en pantalla. */
export interface FaceBox {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Giro a los lados y ladeo de la cabeza, en grados (0 = de frente). */
  yaw: number;
  roll: number;
  /** Ojos abiertos (0..1), o -1 si no se pudo saber. */
  eyesOpen: number;
}

export interface FaceEvent extends FrameEvent {
  faces: number;
  face?: FaceBox;
}

export interface SmartCameraHandle {
  /** Toma una foto (necesita photo) y devuelve su dirección file:// en la caché. */
  capture(): Promise<string>;
}

interface NativeProps extends ViewProps {
  ref?: Ref<SmartCameraHandle>;
  active: boolean;
  facing?: 'front' | 'back';
  detect?: 'pose' | 'face';
  /** Lista para tomar fotos con capture(). */
  photo?: boolean;
  onPose?: (e: { nativeEvent: PoseEvent }) => void;
  onFace?: (e: { nativeEvent: FaceEvent }) => void;
  onCameraError?: (e: { nativeEvent: { reason: string } }) => void;
}

/** Solo existe en Android con la app compilada con este módulo. */
export const smartCameraAvailable = Platform.OS === 'android' && requireOptionalNativeModule('SmartCamera') != null;

export const SmartCamera: ComponentType<NativeProps> | null = smartCameraAvailable ? requireNativeView<NativeProps>('SmartCamera') : null;

/** Pide la cámara explicando para qué; true si la dio. */
export async function askCamera(why: { title: string; message: string }): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA)) return true;
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA, {
      ...why,
      buttonPositive: 'Permitir',
      buttonNegative: 'Ahora no',
    });
    return result === PermissionsAndroid.RESULTS.GRANTED;
  } catch { return false; }
}
