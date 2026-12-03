import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { color, fuente, medida } from '../../../ui/adn';
import { Icon } from '../../../ui/icons';
import type { PhoneStand } from '../../../world/person-anim';
import { letraValle, Opcion, Placa, VALLE } from './movement-kit';

/*
 * Antes del primer ejercicio con cámara, bajo tu personaje (que lo hace en 3D):
 * dónde apoyar el celular, con cosas de la casa. Tres lugares para elegir (el
 * que tu personaje está mostrando queda marcado; tocar otro lo muestra) y dos
 * recordatorios cortos: lejos, para que te vea de pies a cabeza, y con la luz
 * de frente. Pocas palabras: el celular queda lejos y se lee de un vistazo.
 */

const STANDS: readonly { id: PhoneStand; label: string; glyph: ReactNode }[] = [
  { id: 'silla', label: 'En una silla', glyph: <ChairGlyph /> },
  { id: 'piso', label: 'En el piso', glyph: <FloorGlyph /> },
  { id: 'mesa', label: 'En una mesa', glyph: <TableGlyph /> },
];
/** Ancho desde el que los tres lugares van uno al lado del otro (crece con la letra del sistema). */
const OPTION_W = 92;

export function PlacementGuide({ stand, onPick }: { stand: PhoneStand; onPick?: (stand: PhoneStand) => void }) {
  const basis = OPTION_W * useWindowDimensions().fontScale;
  return (
    <Placa>
      <Text style={letraValle.titulo} accessibilityRole="header">
        Primero, el celular
      </Text>
      <View style={styles.row}>
        {STANDS.map((s) => (
          // El lugar que tu personaje está enseñando queda relleno y con su visto.
          <Opcion
            key={s.id}
            vertical
            dibujo={
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
                <Svg width={50} height={50} viewBox="0 0 64 64">
                  {s.glyph}
                </Svg>
              </View>
            }
            texto={s.label}
            on={s.id === stand}
            etiqueta={`${s.label}, de pie y apoyado`}
            pista="Tu personaje te muestra cómo"
            onPress={onPick ? () => onPick(s.id) : undefined}
            style={[styles.grow, { flexBasis: basis }]}
          />
        ))}
      </View>
      <View style={styles.row}>
        <Hint icon={<Icon name="zapatilla" size={28} color={VALLE.hondo} />} text="A 3 pasos, de pies a cabeza" />
        <Hint icon={<SunGlyph />} text="Luz de frente" />
      </View>
    </Placa>
  );
}

function Hint({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <View style={styles.hint}>
      {icon}
      <Text style={styles.hintText}>{text}</Text>
    </View>
  );
}

/* ---------- Dibujos: el trazo grueso de los íconos, el celular en tinta y los muebles en naranja suave ---------- */

const FURNITURE = VALLE.borde;
const STROKE = { fill: 'none', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** El celular de pie, un poco inclinado hacia atrás contra lo que lo sostiene. */
function Phone({ x, y }: { x: number; y: number }) {
  return (
    <>
      <Rect x={x} y={y} width={11} height={19} rx={2.5} fill={color.tinta} transform={`rotate(9 ${x + 5.5} ${y + 19})`} />
      <Circle cx={x + 6.5} cy={y + 3.5} r={1.4} fill="#FFFFFF" />
    </>
  );
}

/** Sobre el asiento de otra silla, contra el respaldo. */
function ChairGlyph() {
  return (
    <>
      <Path d="M46 14 V56 M18 40 H46 M20 40 V56" stroke={FURNITURE} {...STROKE} />
      <Phone x={31} y={18} />
    </>
  );
}

/** En el piso, sobre dos libros y contra una caja. */
function FloorGlyph() {
  return (
    <>
      <Path d="M6 57 H58" stroke={FURNITURE} {...STROKE} />
      <Rect x={36} y={34} width={18} height={20} rx={2} stroke={FURNITURE} {...STROKE} />
      <Path d="M16 53 H34 M18 47 H33" stroke="#E0457B" {...STROKE} />
      <Phone x={22} y={25} />
    </>
  );
}

/** Sobre una mesa, contra un tarro. */
function TableGlyph() {
  return (
    <>
      <Path d="M8 36 H56 M14 36 V57 M50 36 V57" stroke={FURNITURE} {...STROKE} />
      <Rect x={37} y={22} width={10} height={11} rx={2} fill="#F2A65A" />
      <Phone x={24} y={14} />
    </>
  );
}

function SunGlyph() {
  return (
    <Svg width={26} height={26} viewBox="0 0 64 64">
      <Circle cx={32} cy={32} r={12} fill={color.sol} stroke="#E0A400" strokeWidth={4} />
      <Path d="M32 6 V13 M32 51 V58 M6 32 H13 M51 32 H58 M13.6 13.6 L18.5 18.5 M45.5 45.5 L50.4 50.4 M13.6 50.4 L18.5 45.5 M45.5 18.5 L50.4 13.6" stroke="#E0A400" {...STROKE} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  grow: { flexGrow: 1 },
  hint: { flexGrow: 1, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 14, paddingVertical: 6, borderRadius: medida.pildora, backgroundColor: VALLE.suave },
  hintText: { flexShrink: 1, fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 22, color: VALLE.hondo },
});
