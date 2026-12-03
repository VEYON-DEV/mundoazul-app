import { type AvatarConfig, mixHex, shadeHex } from '@mundoazul/shared';
import type { Ref } from 'react';
import { View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { FacialHair, Hair, Hat, type HeadDims, HeadShape, Nose } from './avatar-face-parts';

/*
 * Dibujo vectorial de la cara (estilo bloques, con las mismas medidas que el
 * 3D). Lo que se ve en el juego es la cara en 3D de AvatarFace; este dibujo
 * queda para lo que necesita vectores: los retratos PNG del personaje sobre
 * otras apps y el caso en que el celular no puede dibujar en 3D.
 */

const SHAPE = {
  redonda: { w: 54, h: 52, r: 10 },
  cuadrada: { w: 56, h: 52, r: 4 },
  ovalada: { w: 50, h: 56, r: 14 },
  corazon: { w: 54, h: 54, r: 9 },
} as const;

const LIPSTICK = { rosado: '#D9668A', rojo: '#C0303A', coral: '#E8705A', vino: '#8A2440' } as const;

/** Gestos de la cara: la cabeza que habla (AvatarHead) los usa para darle vida. */
export type Expression = 'neutral' | 'feliz' | 'sorpresa' | 'pensando' | 'orgullo';

const BROW_LIFT: Record<Expression, number> = { neutral: 0, feliz: 1.2, sorpresa: 3.5, pensando: 0, orgullo: 1.5 };

export function FaceDrawing({
  config: c,
  size = 56,
  background = true,
  expression = 'neutral',
  mouthOpen = 0,
  eyesClosed = false,
  svgRef,
}: {
  config: AvatarConfig;
  size?: number;
  background?: boolean;
  expression?: Expression;
  /** 0..1 mientras habla: la boca se abre y se cierra. */
  mouthOpen?: number;
  /** Parpadeo. */
  eyesClosed?: boolean;
  /** Solo para pasar el retrato a PNG (el personaje sobre otras apps). */
  svgRef?: Ref<Svg>;
}) {
  const s = SHAPE[c.faceShape];
  const w = s.w + c.faceWidth * 3;
  const hgt = s.h + c.faceLength * 3;
  const h: HeadDims = { x: 50 - w / 2, y: 53 - hgt / 2, w, h: hgt, r: s.r };
  const cx = 50;
  const skin = c.skin;
  const hair = mixHex(c.hairColor, '#C9CCD1', c.hairGray * 0.12);
  const streak = mixHex(c.hairColor, '#ECEDEF', 0.75);
  const k = 1 + c.eyeSize * 0.13;
  const eyeY = h.y + h.h * (0.42 - c.eyeHeight * 0.035);
  const eyeDX = h.w * (0.21 + c.eyeSpacing * 0.025);
  const mouthY = h.y + h.h * 0.76;
  const mk = 1 + c.mouthWidth * 0.12;
  const style = c.hairStyle;
  const hidden = c.hat === 'panuelo-cabeza';
  const long = !hidden && ['melena', 'melena-larga', 'media-melena', 'trenza', 'cola'].includes(style);
  const lip = c.lipstick === 'no' ? mixHex(shadeHex(skin, 0.85), '#B85A55', 0.35) : LIPSTICK[c.lipstick];
  const line = c.lipstick === 'no' ? '#8A3B2E' : shadeHex(lip, 0.8);
  const wrinkle = shadeHex(skin, 0.8);
  const ek = 1 + c.earSize * 0.15;
  const shoulders = 64 + c.build * 4;
  const wide = expression === 'sorpresa' ? 1.18 : 1;
  const eyeH = { normales: 11, redondos: 13, almendrados: 8, serenos: 9, caidos: 10, sonrientes: 11 }[c.eyes] * k * wide;
  const eyeW = 12 * k * wide;
  const look = expression === 'pensando' ? { x: 1.6, y: -1.6 } : { x: 0, y: 0 };
  const happyEyes = expression === 'orgullo' || (c.eyes === 'sonrientes' && expression !== 'sorpresa');

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg ref={svgRef} width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="fondo" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#BFE3FF" />
            <Stop offset="1" stopColor="#E9F5FF" />
          </LinearGradient>
        </Defs>
        {background ? <Rect x={0} y={0} width={100} height={100} rx={26} fill="url(#fondo)" /> : null}

        {/* Hombros con la ropa */}
        <Rect x={50 - shoulders / 2} y={84} width={shoulders} height={22} rx={8} fill={c.topColor} />
        {c.top === 'chompa-v' || c.top === 'cardigan' || c.top === 'saco' ? <Path d="M 42 84 L 50 96 L 58 84 Z" fill={c.topColor2} /> : null}
        <Rect x={43} y={78} width={14} height={9} fill={shadeHex(skin, 0.92)} />

        {/* Pelo largo detrás de la cabeza */}
        {long ? (
          <Rect x={h.x - 4} y={h.y + 4} width={h.w + 8} height={h.h + (style === 'melena-larga' ? 22 : style === 'media-melena' ? 4 : 10)} rx={8} fill={shadeHex(hair, 0.92)} />
        ) : null}
        {!hidden && (style === 'permanente' || style === 'afro') ? (
          <Rect x={h.x - (style === 'afro' ? 13 : 9)} y={h.y - (style === 'afro' ? 12 : 6)} width={h.w + (style === 'afro' ? 26 : 18)} height={h.h * (style === 'afro' ? 0.95 : 0.75)} rx={16} fill={hair} />
        ) : null}
        {!hidden && style === 'recogido' ? <Rect x={h.x + h.w - 6} y={h.y + h.h * 0.55} width={12} height={12} rx={5} fill={shadeHex(hair, 0.9)} /> : null}

        {/* Cabeza y orejas */}
        {[h.x - 4, h.x + h.w - 2].map((x) => (
          <Rect key={x} x={x} y={h.y + h.h * 0.38} width={6} height={12 * ek} rx={2} fill={shadeHex(skin, 0.94)} />
        ))}
        <HeadShape shape={c.faceShape} h={h} fill={skin} />

        {/* Aretes */}
        {c.ears !== 'ninguno' && !hidden ? (
          <G fill={c.earsColor}>
            <Rect x={h.x - 3} y={h.y + h.h * 0.38 + 12 * ek} width={4} height={4} rx={2} />
            <Rect x={h.x + h.w - 1} y={h.y + h.h * 0.38 + 12 * ek} width={4} height={4} rx={2} />
          </G>
        ) : null}

        {/* Cabello */}
        {hidden ? null : <Hair style={style} color={hair} streak={streak} gray={c.hairGray} h={h} tie={c.hairTieColor} />}

        {/* Arrugas */}
        {c.wrinkles >= 1
          ? [-1, 1].map((sd) => (
              <Path
                key={`w${sd}`}
                d={`M ${cx + sd * (eyeDX + eyeW / 2 + 2)} ${eyeY - 2} l ${sd * 4} -2 M ${cx + sd * (eyeDX + eyeW / 2 + 2)} ${eyeY + 2} l ${sd * 4} 2`}
                stroke={wrinkle}
                strokeWidth={1.2}
                strokeLinecap="round"
              />
            ))
          : null}
        {c.wrinkles >= 2
          ? [-1, 1].map((sd) => (
              <Path key={`n${sd}`} d={`M ${cx + sd * 9 * mk} ${mouthY - 9} q ${sd * 3} 4 ${sd * 2} 9`} stroke={wrinkle} strokeWidth={1.3} fill="none" strokeLinecap="round" />
            ))
          : null}
        {c.wrinkles >= 2 && !['flequillo', 'permanente', 'afro'].includes(style) && !hidden ? (
          <Path d={`M ${cx - 8} ${eyeY - 17} h 16 ${c.wrinkles >= 3 ? `M ${cx - 6} ${eyeY - 20.5} h 12` : ''}`} stroke={wrinkle} strokeWidth={1.2} strokeLinecap="round" />
        ) : null}

        {/* Cejas */}
        {[-1, 1].map((sd) => {
          const bx = cx + sd * eyeDX;
          const by = eyeY - eyeH / 2 - 5 - BROW_LIFT[expression] - (expression === 'pensando' && sd === -1 ? 3 : 0);
          const angle = c.brows === 'caidas' ? sd * 9 : c.brows === 'anguladas' ? sd * -9 : 0;
          const bw = 14 + c.browThickness * 0.6;
          const bt = 3 + c.browThickness * 0.9;
          return c.brows === 'arqueadas' ? (
            <Path
              key={`b${sd}`}
              d={`M ${bx - bw / 2} ${by + 1.5} Q ${bx} ${by - 3} ${bx + bw / 2} ${by + 1.5}`}
              stroke={c.browColor}
              strokeWidth={bt}
              strokeLinecap="round"
              fill="none"
            />
          ) : (
            <Rect key={`b${sd}`} x={bx - bw / 2} y={by - bt / 2} width={bw} height={bt} rx={1.5} fill={c.browColor} transform={angle ? `rotate(${angle} ${bx} ${by})` : undefined} />
          );
        })}

        {/* Ojos */}
        {[-1, 1].map((sd) => {
          const ex = cx + sd * eyeDX;
          if (eyesClosed) {
            return <Path key={`e${sd}`} d={`M ${ex - eyeW / 2} ${eyeY} Q ${ex} ${eyeY + 2.5} ${ex + eyeW / 2} ${eyeY}`} stroke={shadeHex(skin, 0.55)} strokeWidth={2.4} strokeLinecap="round" fill="none" />;
          }
          if (happyEyes) {
            return (
              <G key={`e${sd}`}>
                <Path d={`M ${ex - 6 * k} ${eyeY + 2} Q ${ex} ${eyeY - 5 * k} ${ex + 6 * k} ${eyeY + 2}`} stroke={shadeHex(c.eyeColor, 0.6)} strokeWidth={2.6} strokeLinecap="round" fill="none" />
                {c.lashes === 'si' ? <Path d={`M ${ex + sd * 6 * k} ${eyeY + 1} l ${sd * 3} -3`} stroke="#2A211E" strokeWidth={1.6} strokeLinecap="round" /> : null}
              </G>
            );
          }
          const iw = eyeW * 0.6;
          const ih = Math.min(eyeH - 2, eyeW * 0.75);
          return (
            <G key={`e${sd}`}>
              <Rect x={ex - eyeW / 2} y={eyeY - eyeH / 2} width={eyeW} height={eyeH} rx={3} fill="#FAFAF7" />
              <Rect x={ex - iw / 2 + look.x} y={eyeY - ih / 2 + (c.eyes === 'serenos' ? 1 : 0) + look.y} width={iw} height={ih} rx={2} fill={c.eyeColor} />
              <Rect x={ex - 1.5 + look.x} y={eyeY - 1.5 + look.y} width={3} height={4} rx={1} fill="#111" />
              <Rect x={ex + 0.5 + look.x} y={eyeY - ih / 2 + 1 + look.y} width={2} height={2} fill="#FFF" />
              {c.eyes === 'serenos' ? <Rect x={ex - eyeW / 2 - 0.5} y={eyeY - eyeH / 2 - 1} width={eyeW + 1} height={eyeH * 0.42} rx={1} fill={shadeHex(skin, 0.9)} /> : null}
              {c.eyes === 'caidos' ? (
                <Path d={`M ${ex} ${eyeY - eyeH / 2 - 0.5} L ${ex + sd * (eyeW / 2 + 1)} ${eyeY - eyeH / 2 - 0.5} L ${ex + sd * (eyeW / 2 + 1)} ${eyeY + 1} Z`} fill={shadeHex(skin, 0.88)} />
              ) : null}
              {c.lashes === 'si' ? (
                <Path d={`M ${ex - eyeW / 2} ${eyeY - eyeH / 2} h ${eyeW} l ${sd * 2.5} -2.5`} stroke="#2A211E" strokeWidth={1.6} strokeLinecap="round" fill="none" />
              ) : null}
              {c.eyeBags === 'si' ? <Path d={`M ${ex - eyeW / 2 + 1} ${eyeY + eyeH / 2 + 2} q ${eyeW / 2 - 1} 2.5 ${eyeW - 2} 0`} stroke={shadeHex(skin, 0.82)} strokeWidth={1.4} fill="none" /> : null}
            </G>
          );
        })}

        {/* Lentes */}
        {c.glasses !== 'ninguno' ? (
          <G stroke={c.glassesColor} strokeWidth={c.glasses === 'gruesos' ? 3.2 : 2} fill={c.glasses === 'sol' ? '#1E2433' : 'none'}>
            {[-1, 1].map((sd) => (
              <Rect
                key={`g${sd}`}
                x={cx + sd * eyeDX - 9}
                y={c.glasses === 'lectura' ? eyeY - 1 : eyeY - 8}
                width={18}
                height={c.glasses === 'lectura' ? 9 : 15}
                rx={c.glasses === 'redondos' ? 7.5 : 3}
              />
            ))}
            <Path d={`M ${cx - eyeDX + 9} ${eyeY - 3} L ${cx + eyeDX - 9} ${eyeY - 3}`} fill="none" />
          </G>
        ) : null}

        {/* Nariz */}
        <Nose shape={c.nose} size={c.noseSize} width={c.noseWidth} y={eyeY + 5} color={shadeHex(skin, 0.9)} />

        {/* Rubor */}
        {c.cheeks === 'rubor' || expression === 'feliz' || expression === 'orgullo' ? (
          <G fill="#F09A9A" opacity={0.75}>
            <Rect x={h.x + 5} y={mouthY - 9} width={9} height={4} rx={2} />
            <Rect x={h.x + h.w - 14} y={mouthY - 9} width={9} height={4} rx={2} />
          </G>
        ) : null}
        {c.mark === 'lunar' ? <Rect x={cx + 11 * mk} y={mouthY - 6} width={2.6} height={2.6} rx={1.3} fill="#4A2C1A" /> : null}
        {c.mark === 'pecas' ? (
          <G fill={shadeHex(skin, 0.72)}>
            {[-12, -8, -4, 4, 8, 12].map((dx, i) => (
              <Rect key={dx} x={cx + dx} y={eyeY + 9 + (i % 2) * 3} width={1.8} height={1.8} rx={0.9} />
            ))}
          </G>
        ) : null}

        {/* Barba y bigote */}
        <FacialHair style={c.facialHair} color={c.beardColor} skin={skin} h={h} mouthY={mouthY} />

        {/* Boca: abierta mientras habla; si no, según el gesto o la que eligió */}
        {mouthOpen > 0.08 ? (
          <G>
            <Rect x={cx - 6 * mk} y={mouthY - 2.5} width={12 * mk} height={2 + 7 * mouthOpen} rx={3 + 2 * mouthOpen} fill="#5A1E1E" />
            <Rect x={cx - 3.5 * mk} y={mouthY - 0.5 + 5 * mouthOpen} width={7 * mk} height={1.6 + 1.2 * mouthOpen} rx={1} fill="#D86A75" />
          </G>
        ) : expression === 'sorpresa' ? (
          <Rect x={cx - 3.5} y={mouthY - 3} width={7} height={8} rx={3.5} fill="#5A1E1E" />
        ) : expression === 'pensando' ? (
          <Rect x={cx - 2 * mk} y={mouthY - 1} width={9 * mk} height={2.4} rx={1.2} fill={line} transform={`rotate(-8 ${cx} ${mouthY})`} />
        ) : expression === 'feliz' || expression === 'orgullo' ? (
          <G>
            <Path d={`M ${cx - 9 * mk} ${mouthY - 3} Q ${cx} ${mouthY + (expression === 'orgullo' ? 10 : 8)} ${cx + 9 * mk} ${mouthY - 3} Z`} fill="#5A1E1E" />
            <Rect x={cx - 7 * mk} y={mouthY - 3} width={14 * mk} height={2.6} fill="#FAFAF7" />
          </G>
        ) : c.mouth === 'tranquila' ? (
          <Rect x={cx - 6 * mk} y={mouthY - 1} width={12 * mk} height={2.5} rx={1.2} fill={line} />
        ) : c.mouth === 'sonrisa' ? (
          <Path d={`M ${cx - 8 * mk} ${mouthY - 2} Q ${cx} ${mouthY + 5} ${cx + 8 * mk} ${mouthY - 2}`} stroke={line} strokeWidth={2.8} strokeLinecap="round" fill="none" />
        ) : (
          <G>
            <Path d={`M ${cx - 9 * mk} ${mouthY - 3} Q ${cx} ${mouthY + (c.mouth === 'risa' ? 10 : 7)} ${cx + 9 * mk} ${mouthY - 3} Z`} fill="#5A1E1E" />
            <Rect x={cx - 7 * mk} y={mouthY - 3} width={14 * mk} height={2.6} fill="#FAFAF7" />
          </G>
        )}
        {c.lips > 0 || c.lipstick !== 'no' ? (
          <Rect x={cx - 5 * mk} y={mouthY + (c.mouth === 'risa' ? 7 : c.mouth === 'amplia' ? 5 : 2.5)} width={10 * mk} height={1.6 + Math.max(0, c.lips) * 0.8} rx={1} fill={lip} />
        ) : null}

        {/* Sombrero */}
        <Hat style={c.hat} color={c.hatColor} second={c.hatColor2} h={h} />
      </Svg>
    </View>
  );
}
