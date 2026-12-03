import { type AvatarConfig, mixHex, shadeHex } from '@mundoazul/shared';
import { G, Path, Rect } from 'react-native-svg';

/*
 * Piezas de la cara de AvatarFace (cabeza, nariz, cabello, barba y sombrero),
 * en las mismas coordenadas 0..100 del retrato.
 */

export interface HeadDims {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
}

export function HeadShape({ shape, h, fill }: { shape: AvatarConfig['faceShape']; h: HeadDims; fill: string }) {
  if (shape === 'corazon') {
    const { x, y, w, h: hh } = h;
    return <Path d={`M ${x + 6} ${y} H ${x + w - 6} Q ${x + w} ${y} ${x + w} ${y + 6} V ${y + hh * 0.6} L ${x + w * 0.72} ${y + hh} H ${x + w * 0.28} L ${x} ${y + hh * 0.6} V ${y + 6} Q ${x} ${y} ${x + 6} ${y} Z`} fill={fill} />;
  }
  return <Rect x={h.x} y={h.y} width={h.w} height={h.h} rx={h.r} fill={fill} />;
}

export function Nose({ shape, size, width, y, color }: { shape: AvatarConfig['nose']; size: number; width: number; y: number; color: string }) {
  const nk = 1 + size * 0.15;
  const nw = 7 * (1 + width * 0.18);
  const nh = 9 * nk;
  switch (shape) {
    case 'recta':
      return <Rect x={50 - nw / 2} y={y} width={nw} height={nh} rx={2.5} fill={color} />;
    case 'respingada':
      return <Rect x={50 - nw / 2} y={y + 1} width={nw} height={nh * 0.8} rx={3.5} fill={color} />;
    case 'aguilena':
      return <Path d={`M ${50 - nw / 2} ${y} H ${50 + nw / 2} L ${50 + nw / 2 + 1.5} ${y + nh * 1.15} H ${50 - nw / 2} Z`} fill={color} />;
    case 'redonda':
      return (
        <G fill={color}>
          <Rect x={50 - nw * 0.4} y={y} width={nw * 0.8} height={nh} rx={2.5} />
          <Rect x={50 - nw * 0.65} y={y + nh * 0.55} width={nw * 1.3} height={nh * 0.5} rx={3} />
        </G>
      );
  }
}

export function Hair({ style, color, streak, gray, h, tie }: { style: AvatarConfig['hairStyle']; color: string; streak: string; gray: number; h: HeadDims; tie: string }) {
  const top = (th: number, inset = 0) => (
    <G>
      <Rect x={h.x - 2 + inset} y={h.y - 4} width={h.w + 4 - inset * 2} height={th} rx={6} fill={color} />
      {Array.from({ length: gray * 2 }, (_, i) => (
        <Rect key={i} x={h.x + 6 + ((i * 0.37) % 1) * (h.w - 22)} y={h.y - 2 + (i % 2) * 3} width={9} height={1.6} rx={0.8} fill={streak} />
      ))}
    </G>
  );
  const sides = (len: number, wide = 5) => (
    <G fill={color}>
      <Rect x={h.x - 3} y={h.y + 2} width={wide} height={len} rx={2} />
      <Rect x={h.x + h.w + 3 - wide} y={h.y + 2} width={wide} height={len} rx={2} />
    </G>
  );
  const cx = h.x + h.w / 2;
  switch (style) {
    case 'calvo':
      return null;
    case 'rapado':
      return <Rect x={h.x} y={h.y - 1} width={h.w} height={6} rx={4} fill={color} opacity={0.75} />;
    case 'calvicie':
      return sides(16, 6);
    case 'entradas':
      return (
        <G>
          {sides(16, 6)}
          <Rect x={h.x + h.w * 0.2} y={h.y - 2} width={h.w * 0.15} height={4} rx={2} fill={color} />
          <Rect x={h.x + h.w * 0.65} y={h.y - 2} width={h.w * 0.15} height={4} rx={2} fill={color} />
        </G>
      );
    case 'corto':
      return (
        <G>
          {top(12)}
          {sides(12)}
        </G>
      );
    case 'raya-lado':
      return (
        <G>
          {top(12)}
          {sides(12)}
          <Path d={`M ${h.x + h.w * 0.3} ${h.y - 4} Q ${h.x + h.w * 0.85} ${h.y - 6} ${h.x + h.w + 2} ${h.y + 9} L ${h.x + h.w * 0.3} ${h.y + 5} Z`} fill={color} />
        </G>
      );
    case 'tupe':
      return (
        <G>
          {top(11)}
          {sides(11, 4)}
          <Rect x={cx - h.w * 0.38} y={h.y - 11} width={h.w * 0.76} height={12} rx={6} fill={color} />
        </G>
      );
    case 'peinado-atras':
      return (
        <G>
          {top(11, 3)}
          {sides(14, 4)}
        </G>
      );
    case 'flequillo':
      return (
        <G>
          {top(13)}
          {sides(20)}
          <Rect x={h.x + 4} y={h.y + 6} width={h.w - 8} height={8} rx={3} fill={color} />
        </G>
      );
    case 'mono':
      return (
        <G>
          <Rect x={cx - 10} y={h.y - 16} width={20} height={16} rx={7} fill={color} />
          {top(14)}
          {sides(18)}
        </G>
      );
    case 'recogido':
      return (
        <G>
          {top(14)}
          {sides(18)}
          <Rect x={h.x + h.w - 2} y={h.y + h.h * 0.5} width={6} height={4} rx={2} fill={tie} />
        </G>
      );
    case 'cola':
    case 'trenza':
      return (
        <G>
          {top(14)}
          {sides(20)}
          <Rect x={h.x + h.w - 4} y={h.y + 4} width={6} height={5} rx={2} fill={tie} />
        </G>
      );
    case 'rizado':
    case 'ondulado':
    case 'permanente':
    case 'afro':
      return (
        <G>
          {top(15)}
          {[0, 1, 2, 3].map((i) => (
            <Rect key={i} x={h.x - 2 + i * (h.w / 3.4)} y={h.y - 9} width={h.w / 3} height={12} rx={6} fill={color} />
          ))}
          {sides(style === 'ondulado' ? 24 : 28, style === 'rizado' || style === 'afro' ? 8 : 6)}
        </G>
      );
    case 'melena':
    case 'melena-larga':
    case 'media-melena':
      return (
        <G>
          {top(15)}
          {sides(h.h * (style === 'media-melena' ? 0.7 : 0.8), 7)}
        </G>
      );
  }
}

export function FacialHair({ style, color, skin, h, mouthY }: { style: AvatarConfig['facialHair']; color: string; skin: string; h: HeadDims; mouthY: number }) {
  const cx = h.x + h.w / 2;
  const stache = (w: number, t: number) => <Rect x={cx - w / 2} y={mouthY - 7} width={w} height={t} rx={2} fill={color} />;
  const jaw = (drop: number) =>
    `M ${h.x} ${h.y + h.h * 0.55} L ${h.x} ${h.y + h.h - 4} Q ${cx} ${h.y + h.h + drop} ${h.x + h.w} ${h.y + h.h - 4} L ${h.x + h.w} ${h.y + h.h * 0.55} L ${h.x + h.w - 6} ${h.y + h.h * 0.55} L ${h.x + h.w - 8} ${mouthY + 4} L ${h.x + 8} ${mouthY + 4} L ${h.x + 6} ${h.y + h.h * 0.55} Z`;
  switch (style) {
    case 'ninguno':
      return null;
    case 'sombra':
      return (
        <G fill={mixHex(skin, color, 0.4)} opacity={0.9}>
          <Path d={jaw(2)} />
          <Rect x={cx - 9} y={mouthY - 8} width={18} height={5} rx={2} />
          <Rect x={cx - 8} y={mouthY + 2} width={16} height={8} rx={3} />
        </G>
      );
    case 'bigote':
      return stache(20, 4);
    case 'bigote-grueso':
      return (
        <G>
          {stache(24, 6)}
          <Rect x={cx - 13} y={mouthY - 4} width={4} height={8} rx={1.5} fill={color} />
          <Rect x={cx + 9} y={mouthY - 4} width={4} height={8} rx={1.5} fill={color} />
        </G>
      );
    case 'chivo':
      return <Rect x={cx - 5} y={mouthY + 5} width={10} height={9} rx={3} fill={color} />;
    case 'candado':
      return (
        <G>
          {stache(18, 4)}
          <Rect x={cx - 7} y={mouthY + 4} width={14} height={7} rx={3} fill={color} />
        </G>
      );
    case 'patillas':
      return (
        <G fill={color}>
          <Rect x={h.x} y={h.y + h.h * 0.35} width={5} height={h.h * 0.35} rx={2} />
          <Rect x={h.x + h.w - 5} y={h.y + h.h * 0.35} width={5} height={h.h * 0.35} rx={2} />
        </G>
      );
    case 'barba-corta':
    case 'barba-completa':
      return (
        <G>
          <Path d={jaw(style === 'barba-completa' ? 14 : 6)} fill={color} />
          {stache(22, 5)}
        </G>
      );
  }
}

export function Hat({ style, color, second, h }: { style: AvatarConfig['hat']; color: string; second: string; h: HeadDims }) {
  const cx = h.x + h.w / 2;
  switch (style) {
    case 'ninguno':
      return null;
    case 'sombrero-paja':
      return (
        <G>
          <Rect x={h.x - 14} y={h.y - 2} width={h.w + 28} height={6} rx={3} fill="#D8BB78" />
          <Rect x={h.x + 2} y={h.y - 18} width={h.w - 4} height={18} rx={4} fill="#D8BB78" />
          <Rect x={h.x + 2} y={h.y - 7} width={h.w - 4} height={5} fill={color} />
        </G>
      );
    case 'sombrero-andino':
      return (
        <G>
          <Rect x={h.x - 8} y={h.y - 2} width={h.w + 16} height={5} rx={2.5} fill="#F0E8D6" />
          <Rect x={h.x + 4} y={h.y - 28} width={h.w - 8} height={28} rx={4} fill="#F0E8D6" />
          <Rect x={h.x + 4} y={h.y - 8} width={h.w - 8} height={5} fill="#24262B" />
        </G>
      );
    case 'sombrero-ala': {
      const felt = shadeHex(color, 0.62);
      return (
        <G>
          <Rect x={h.x - 10} y={h.y - 2} width={h.w + 20} height={5} rx={2.5} fill={felt} />
          <Rect x={h.x + 3} y={h.y - 19} width={h.w - 6} height={19} rx={5} fill={felt} />
          <Rect x={h.x + 3} y={h.y - 7} width={h.w - 6} height={4} fill="#24262B" />
        </G>
      );
    }
    case 'panuelo-cabeza':
      return (
        <G>
          <Path d={`M ${h.x - 4} ${h.y + h.h * 0.7} V ${h.y + 4} Q ${h.x - 4} ${h.y - 8} ${cx} ${h.y - 8} Q ${h.x + h.w + 4} ${h.y - 8} ${h.x + h.w + 4} ${h.y + 4} V ${h.y + h.h * 0.7} H ${h.x + h.w - 3} V ${h.y + 7} H ${h.x + 3} V ${h.y + h.h * 0.7} Z`} fill={color} />
          {[-12, 0, 12].map((dx) => (
            <Rect key={dx} x={cx + dx - 2} y={h.y - 4 + (dx === 0 ? 0 : 2)} width={4} height={4} rx={1} fill={second} transform={`rotate(45 ${cx + dx} ${h.y - 2})`} />
          ))}
        </G>
      );
    case 'gorra':
      return (
        <G>
          <Rect x={h.x - 2} y={h.y - 10} width={h.w + 4} height={16} rx={7} fill={color} />
          <Rect x={h.x + 4} y={h.y + 3} width={h.w * 0.7} height={5} rx={2.5} fill={shadeHex(color, 0.8)} />
        </G>
      );
    case 'boina':
      return <Rect x={h.x - 6} y={h.y - 9} width={h.w + 12} height={11} rx={5.5} fill={color} transform={`rotate(-6 ${cx} ${h.y - 4})`} />;
    case 'chullo':
      return (
        <G>
          <Rect x={h.x - 2} y={h.y - 14} width={h.w + 4} height={20} rx={8} fill={color} />
          <Rect x={h.x - 2} y={h.y - 4} width={h.w + 4} height={4} fill="#FAFAF7" opacity={0.85} />
          <Rect x={h.x - 5} y={h.y + 4} width={7} height={18} rx={3} fill={color} />
          <Rect x={h.x + h.w - 2} y={h.y + 4} width={7} height={18} rx={3} fill={color} />
          <Rect x={cx - 5} y={h.y - 22} width={10} height={10} rx={5} fill="#FAFAF7" />
        </G>
      );
  }
}
