import * as THREE from 'three';

/*
 * Dónde está cada cosa en Mi casa. Lo leen quienes la arman (account-room y
 * sus piezas), quienes la miran (account-views) y quienes la iluminan
 * (account-light): mover un mueble aquí mueve también su marca y su luz.
 *
 * Armada en embudo, como el concepto 08: al fondo, el armario, la puerta doble
 * abierta al pueblo, los trofeos y el planeta; más cerca, a los lados, el
 * escritorio junto a la ventana y la radio junto al reloj y la campana. Así,
 * en un teléfono vertical, todo lo que importa cabe a la altura de los ojos.
 */

// La sala: x de X0 a X1, z de Z0 (fondo, con la puerta) a Z1 (detrás de la cámara), techo a H, muros de grosor T.
export const ROOM = { X0: -2.2, X1: 2.2, Z0: -2.4, Z1: 7, H: 4.2, T: 0.24 } as const;

/** Puerta doble del fondo (centro, ancho y alto del vano). */
export const DOOR = { x: 0.3, w: 1.3, h: 2.7 } as const;
/** Ventana abierta de la pared izquierda: centro en z, ancho, alféizar y dintel. */
export const WINDOW = { z: 0.75, w: 1.0, sill: 1.0, top: 2.2 } as const;

/** Centro del armario (contra el fondo, a la izquierda). */
export const WARDROBE_X = -1.36;
/** Nicho de trofeos (en el fondo, a la derecha de la puerta) y planeta en su pedestal. */
export const TROPHY = { x: 1.64, y: 1.72 } as const;
export const PLANET = { x: 1.32, z: -1.3, y: 1.3 } as const;
/** Rincón de la voz: la mesita de la radio y, en la pared derecha, el reloj y la campana. */
export const RADIO = { x: 0.92, z: 1.2, yaw: -0.45 } as const;
export const VOICE_Z = { reloj: 0.15, campana: 1.45 } as const;
/** Rincón de tu cuenta: el escritorio, delante de la ventana. */
export const DESK = { x: -0.78, z: 1.5, yaw: 0.45 } as const;

/**
 * Hacia dónde viaja la luz del sol: entra bajo y dorado por la puerta, desde
 * atrás y un poco a la derecha, y cruza la sala hasta la alfombra de tu personaje.
 */
export const SUN = new THREE.Vector3(-0.17, -0.4, 0.9).normalize();
