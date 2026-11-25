import {
  getGlyph,
  measureGlyphText,
  tokenizeGlyphText,
} from "./glyphs";
import { compileMathExpression } from "./mathEval";
import {
  BOARD_WIDTH,
  INK_HEX,
  InkColor,
  LayoutColumn,
  MathBlock,
  StrokePoint,
} from "./types";

function resolveColor(color?: InkColor): string {
  return color && INK_HEX[color] ? INK_HEX[color] : INK_HEX.white;
}

function smoothPolyline(
  rawPoints: Array<[number, number]>,
  wobbleAmp: number,
  rng: () => number
): StrokePoint[] {
  if (rawPoints.length === 0) return [];
  if (rawPoints.length === 1) {
    return [{ x: rawPoints[0][0], y: rawPoints[0][1], pressure: 0.7 }];
  }

  const jittered: Array<[number, number]> = rawPoints.map(([x, y]) => [
    x + (rng() - 0.5) * wobbleAmp,
    y + (rng() - 0.5) * wobbleAmp,
  ]);

  const dense: Array<[number, number]> = [];
  const n = jittered.length;

  for (let i = 0; i < n - 1; i++) {
    const p0 = jittered[Math.max(0, i - 1)];
    const p1 = jittered[i];
    const p2 = jittered[i + 1];
    const p3 = jittered[Math.min(n - 1, i + 2)];

    const dist = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(3, Math.min(18, Math.ceil(dist / 4)));

    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;

      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      dense.push([x, y]);
    }
  }
  dense.push(jittered[n - 1]);

  const total = dense.length;
  return dense.map(([x, y], idx) => {
    const u = total <= 1 ? 0.5 : idx / (total - 1);
    const edge = Math.min(u * 5, (1 - u) * 5, 1);
    const pressure = 0.58 + 0.42 * Math.sin((edge * Math.PI) / 2);
    return { x, y, pressure };
  });
}

function generateHandLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  wobble: number,
  rng: () => number
): StrokePoint[] {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const segs = Math.max(3, Math.min(12, Math.ceil(dist / 45)));
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const arch = Math.sin(t * Math.PI) * (rng() - 0.5) * wobble * 1.25;
    pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + arch]);
  }
  return smoothPolyline(pts, wobble, rng);
}

export type LaidOutPiece =
  | {
      kind: "text";
      x: number;
      y: number;
      text: string;
      fontSize: number;
      textAlign: "left" | "center";
      color: string;
    }
  | {
      kind: "stroke";
      points: StrokePoint[];
      color: string;
      baseWidth: number;
      speedMult?: number;
    };

/** Convert any math string into authentic stroke-by-stroke handwritten pen strokes */
function generateGlyphStrokes(
  text: string,
  startX: number,
  startY: number,
  size: number,
  color: string,
  rng: () => number,
  baseWidth = 3.8
): LaidOutPiece[] {
  const tokens = tokenizeGlyphText(text);
  const out: LaidOutPiece[] = [];
  let cursorX = startX;

  for (const tok of tokens) {
    const glyph = getGlyph(tok.char);
    const isScript = tok.mode !== "normal";
    const scale = isScript ? size * 0.56 : size;
    const yOffset =
      tok.mode === "sup" ? -size * 0.14 : tok.mode === "sub" ? size * 0.46 : 0;

    const charYDrift = (rng() - 0.5) * size * 0.024;
    const slant = -0.04 + (rng() - 0.5) * 0.025;

    for (const rawStroke of glyph.strokes) {
      const transformed: Array<[number, number]> = rawStroke.map(([gx, gy]) => [
        cursorX + (gx + (0.5 - gy) * slant) * scale,
        startY + yOffset + charYDrift + gy * scale,
      ]);
      const wobble = Math.max(0.6, scale * 0.018);
      out.push({
        kind: "stroke",
        points: smoothPolyline(transformed, wobble, rng),
        color,
        baseWidth: isScript ? baseWidth * 0.8 : baseWidth,
        speedMult: 1.05,
      });
    }

    const tracking = tok.char === " " ? 0 : scale * 0.08;
    cursorX += glyph.width * scale + tracking;
  }

  return out;
}

function makeBoxStrokes(
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  rng: () => number
): LaidOutPiece[] {
  return [
    {
      kind: "stroke",
      points: generateHandLine(x - 2, y + 1, x + w + 2, y - 1, 1.5, rng),
      color,
      baseWidth: 3.6,
      speedMult: 1.7,
    },
    {
      kind: "stroke",
      points: generateHandLine(x + w + 1, y - 1, x + w + 2, y + h + 2, 1.5, rng),
      color,
      baseWidth: 3.6,
      speedMult: 1.7,
    },
    {
      kind: "stroke",
      points: generateHandLine(x + w + 2, y + h + 1, x - 2, y + h + 2, 1.5, rng),
      color,
      baseWidth: 3.6,
      speedMult: 1.7,
    },
    {
      kind: "stroke",
      points: generateHandLine(x - 1, y + h + 1, x - 2, y - 1, 1.5, rng),
      color,
      baseWidth: 3.6,
      speedMult: 1.7,
    },
  ];
}

export interface BoardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class SemanticLayoutCursor {
  private layoutMode: "single" | "two-column";
  private headerY = 38;
  private leftY = 38;
  private rightY = 38;
  private centerY = 38;
  private noteY = 44;
  private headerMaxRightX = 0;
  private occupied: BoardRect[] = [];
  private externalObstacles: BoardRect[] = [];

  constructor(layoutMode: "single" | "two-column") {
    this.layoutMode = layoutMode;
  }

  /** Register user-drawn highlights/circles so the AI never writes on top of or under them */
  public setExternalObstacles(rects: BoardRect[]) {
    this.externalObstacles = rects;
  }

  private intersects(a: BoardRect, b: BoardRect, pad = 26): boolean {
    return (
      a.x < b.x + b.w + pad &&
      a.x + a.w + pad > b.x &&
      a.y < b.y + b.h + pad &&
      a.y + a.h + pad > b.y
    );
  }

  /** Shift a proposed rect cleanly out of any AI block OR user highlighter/drawing */
  private resolveNonOverlappingPos(
    col: LayoutColumn,
    x: number,
    y: number,
    w: number,
    h: number
  ): { x: number; y: number } {
    let rx = x;
    let ry = y;

    // For side notes, first try placing safely to the right of any header equation
    if (col === "note" && this.headerMaxRightX > 0) {
      rx = Math.max(rx, this.headerMaxRightX + 56);
    }

    const allObstacles = [...this.occupied, ...this.externalObstacles];

    // Push down cleanly until clear of all AI blocks and user ink
    let safety = 0;
    while (safety < 20) {
      const hit = allObstacles.find((box) =>
        this.intersects({ x: rx, y: ry, w, h }, box, 26)
      );
      if (!hit) break;
      ry = hit.y + hit.h + 30;
      safety++;
    }

    this.occupied.push({ x: rx, y: ry, w, h });
    return { x: rx, y: ry };
  }

  private getColumnX(col: LayoutColumn): number {
    switch (col) {
      case "header":
        return this.layoutMode === "two-column" ? 95 : 120;
      case "left":
        return 95;
      case "right":
        return 660;
      case "note":
        return 760;
      case "center":
      default:
        return this.layoutMode === "two-column" ? 95 : 120;
    }
  }

  private getY(col: LayoutColumn): number {
    switch (col) {
      case "header":
        return this.headerY;
      case "left":
        return Math.max(this.leftY, this.headerY);
      case "right":
        return Math.max(this.rightY, this.headerY);
      case "note": {
        // Keep right-hand scratchpad notes vertically aligned near the active main step
        // so Auto-Follow never yanks the camera back up to Step 1!
        const activeMainY =
          this.layoutMode === "two-column"
            ? Math.max(this.headerY, Math.min(this.leftY, this.rightY))
            : Math.max(this.headerY, this.centerY);
        return Math.max(this.noteY, Math.max(44, activeMainY - 96));
      }
      case "center":
      default:
        return Math.max(this.centerY, this.headerY);
    }
  }

  private advanceY(col: LayoutColumn, delta: number) {
    const start = this.getY(col);
    const next = start + delta;
    switch (col) {
      case "header":
        this.headerY = next;
        this.leftY = Math.max(this.leftY, next);
        this.rightY = Math.max(this.rightY, next);
        this.centerY = Math.max(this.centerY, next);
        break;
      case "left":
        this.leftY = next;
        break;
      case "right":
        this.rightY = next;
        break;
      case "note":
        this.noteY = next;
        break;
      case "center":
      default:
        this.centerY = next;
        break;
    }
  }

  public layoutBlock(block: MathBlock, rng: () => number): LaidOutPiece[] {
    const col: LayoutColumn =
      block.col ??
      (block.type === "note"
        ? "note"
        : this.layoutMode === "two-column"
        ? "left"
        : "center");

    const baseX = this.getColumnX(col);
    const y = this.getY(col);

    switch (block.type) {
      case "equation": {
        const size = block.size ?? (col === "header" ? 62 : 56);
        const textW = measureGlyphText(block.text, size);
        const rawX =
          col === "header" && this.layoutMode === "two-column"
            ? Math.max(80, (BOARD_WIDTH - textW) / 2)
            : baseX;
        const pos = this.resolveNonOverlappingPos(col, rawX, y, textW, size);

        if (col === "header" || col === "left" || col === "center") {
          this.headerMaxRightX = Math.max(this.headerMaxRightX, pos.x + textW);
        }
        this.advanceY(col, pos.y - y + Math.round(size * 1.72));
        return generateGlyphStrokes(
          block.text,
          pos.x,
          pos.y,
          size,
          resolveColor(block.color),
          rng,
          4.2
        );
      }

      case "note": {
        const size = 38;
        const color = resolveColor(block.color ?? "cyan");
        const textW = measureGlyphText(block.text, size);
        const textH = size;
        const boxPadX = block.boxed ? 18 : 0;
        const boxPadY = block.boxed ? 12 : 0;

        const pos = this.resolveNonOverlappingPos(
          col,
          baseX,
          y,
          textW + boxPadX * 2,
          textH + boxPadY * 2
        );

        const pieces: LaidOutPiece[] = generateGlyphStrokes(
          block.text,
          pos.x + boxPadX,
          pos.y + boxPadY,
          size,
          color,
          rng,
          3.3
        );

        if (block.boxed) {
          pieces.push(
            ...makeBoxStrokes(
              pos.x,
              pos.y,
              textW + boxPadX * 2,
              textH + boxPadY * 2,
              color,
              rng
            )
          );
          this.advanceY(col, pos.y - y + Math.round(textH + boxPadY * 2 + 24));
        } else {
          this.advanceY(col, pos.y - y + Math.round(textH + 22));
        }
        return pieces;
      }

      case "stackedCancel": {
        const size = 56;
        const mainColor = resolveColor("white");
        const opColor = resolveColor(block.opColor ?? "red");
        const slashColor = resolveColor(block.slashColor ?? "red");

        const leftW = measureGlyphText(block.leftTerm, size);
        const signW = Math.max(
          measureGlyphText("+", size),
          measureGlyphText("-", size)
        );
        const numW = Math.max(
          measureGlyphText(block.topNum, size),
          measureGlyphText(block.botNum, size)
        );
        const eqW = measureGlyphText("=", size);
        const rhsW = measureGlyphText(block.rhs, size);
        const botRhsStr = `${block.botSign} ${block.botNum}`;
        const botRhsW = measureGlyphText(botRhsStr, size);

        const gap = Math.round(size * 0.28);
        const signGap = Math.round(size * 0.16);

        // Exact sub-pixel column alignment — topNum & botNum share the EXACT same X!
        const relSignX = leftW + gap;
        const relNumX = relSignX + signW + signGap;
        const relEqX = relNumX + numW + gap;
        const relRhsX = relEqX + eqW + gap;
        const relBotRhsX = relRhsX + (rhsW - botRhsW) / 2;
        const blockW = Math.max(relRhsX + rhsW, relBotRhsX + botRhsW) + 32;
        const blockH = Math.round(size * 1.22) + Math.round(size * 1.24) + 14;

        const pos = this.resolveNonOverlappingPos(col, baseX - 14, y, blockW, blockH);
        const leftX = pos.x + 14;
        const signX = leftX + relSignX;
        const numX = leftX + relNumX;
        const eqX = leftX + relEqX;
        const rhsX = leftX + relRhsX;
        const botRhsX = leftX + relBotRhsX;

        const row1Y = pos.y;
        const row2Y = row1Y + Math.round(size * 1.22);
        const lineY = row2Y + Math.round(size * 1.24);

        // Diagonal cancellation slash cuts straight through the exact geometric center of BOTH numbers!
        const numCenterX = numX + numW / 2;
        const slashHalfW = Math.max(12, numW * 0.48);

        const totalEndX = Math.max(rhsX + rhsW, botRhsX + botRhsW) + 18;
        this.advanceY(col, lineY - y + 38);

        return [
          ...generateGlyphStrokes(block.leftTerm, leftX, row1Y, size, mainColor, rng, 3.9),
          ...generateGlyphStrokes(block.topSign, signX, row1Y, size, mainColor, rng, 3.9),
          ...generateGlyphStrokes(block.topNum, numX, row1Y, size, mainColor, rng, 3.9),
          ...generateGlyphStrokes("=", eqX, row1Y, size, mainColor, rng, 3.9),
          ...generateGlyphStrokes(block.rhs, rhsX, row1Y, size, mainColor, rng, 3.9),
          // Bottom inverse operations
          ...generateGlyphStrokes(block.botSign, signX, row2Y, size, opColor, rng, 3.9),
          ...generateGlyphStrokes(block.botNum, numX, row2Y, size, opColor, rng, 3.9),
          ...generateGlyphStrokes(botRhsStr, botRhsX, row2Y, size, opColor, rng, 3.9),
          // Cancellation slash dead-center through topNum & botNum
          {
            kind: "stroke",
            points: generateHandLine(
              numCenterX + slashHalfW,
              row1Y + size * 0.06,
              numCenterX - slashHalfW,
              row2Y + size * 0.98,
              1.4,
              rng
            ),
            color: slashColor,
            baseWidth: 3.9,
            speedMult: 1.8,
          },
          // Horizontal divider bar
          {
            kind: "stroke",
            points: generateHandLine(leftX - 14, lineY, totalEndX, lineY + 2, 1.8, rng),
            color: mainColor,
            baseWidth: 3.6,
            speedMult: 1.5,
          },
        ];
      }

      case "divide": {
        const size = 50;
        const mainColor = resolveColor("white");
        const slashColor = resolveColor(block.slashColor ?? "red");

        const lhsNumW = measureGlyphText(block.lhsNum, size);
        const lhsDenW = measureGlyphText(block.lhsDen, size);
        const rhsNumW = measureGlyphText(block.rhsNum, size);
        const rhsDenW = measureGlyphText(block.rhsDen, size);
        const eqW = measureGlyphText("=", size);

        const lhsBarW = Math.max(lhsNumW, lhsDenW) + 26;
        const rhsBarW = Math.max(rhsNumW, rhsDenW) + 26;
        const totalBlockW = lhsBarW + 24 + eqW + 24 + rhsBarW + 24;
        const totalBlockH = Math.round(size * 1.18) + Math.round(size * 0.24) + size;

        const pos = this.resolveNonOverlappingPos(col, baseX, y, totalBlockW, totalBlockH);

        const lhsCenterX = pos.x + lhsBarW / 2 + 12;
        const eqX = lhsCenterX + lhsBarW / 2 + 24;
        const rhsCenterX = eqX + eqW + 24 + rhsBarW / 2;

        const numY = pos.y;
        const barY = numY + Math.round(size * 1.18);
        const denY = barY + Math.round(size * 0.24);

        const pieces: LaidOutPiece[] = [
          // Left numerator
          ...generateGlyphStrokes(
            block.lhsNum,
            lhsCenterX - lhsNumW / 2,
            numY,
            size,
            mainColor,
            rng,
            3.8
          ),
          // Left fraction bar
          {
            kind: "stroke",
            points: generateHandLine(
              lhsCenterX - lhsBarW / 2,
              barY,
              lhsCenterX + lhsBarW / 2,
              barY + 1,
              1.4,
              rng
            ),
            color: mainColor,
            baseWidth: 3.5,
            speedMult: 1.4,
          },
          // Left denominator
          ...generateGlyphStrokes(
            block.lhsDen,
            lhsCenterX - lhsDenW / 2,
            denY,
            size,
            mainColor,
            rng,
            3.8
          ),
        ];

        // Exact sub-pixel fraction cancellation slash through matching factor
        if (block.cancel) {
          const idx = block.lhsNum.indexOf(block.cancel);
          const lhsNumLeft = lhsCenterX - lhsNumW / 2;
          const prefixW = idx > 0 ? measureGlyphText(block.lhsNum.slice(0, idx), size) : 0;
          const cancelW = measureGlyphText(block.cancel, size);
          const topCenterX = idx >= 0 ? lhsNumLeft + prefixW + cancelW / 2 : lhsCenterX;
          const botCenterX = lhsCenterX;

          pieces.push({
            kind: "stroke",
            points: generateHandLine(
              topCenterX - 10,
              numY + size * 0.08,
              botCenterX + 10,
              denY + size * 0.96,
              1.4,
              rng
            ),
            color: slashColor,
            baseWidth: 3.7,
            speedMult: 1.8,
          });
        }

        // Equals sign & right fraction
        pieces.push(
          ...generateGlyphStrokes(
            "=",
            eqX,
            barY - Math.round(size * 0.52),
            size,
            mainColor,
            rng,
            3.8
          ),
          ...generateGlyphStrokes(
            block.rhsNum,
            rhsCenterX - rhsNumW / 2,
            numY,
            size,
            mainColor,
            rng,
            3.8
          ),
          {
            kind: "stroke",
            points: generateHandLine(
              rhsCenterX - rhsBarW / 2,
              barY,
              rhsCenterX + rhsBarW / 2,
              barY + 1,
              1.4,
              rng
            ),
            color: mainColor,
            baseWidth: 3.5,
            speedMult: 1.4,
          },
          ...generateGlyphStrokes(
            block.rhsDen,
            rhsCenterX - rhsDenW / 2,
            denY,
            size,
            mainColor,
            rng,
            3.8
          )
        );

        this.advanceY(col, denY - y + Math.round(size * 1.65));
        return pieces;
      }

      case "fraction": {
        const size = 48;
        const mainColor = resolveColor(block.color ?? "white");
        const boxColor = resolveColor(block.boxColor ?? "red");
        const prefixW = block.prefix ? measureGlyphText(block.prefix, size) : 0;
        const numW = measureGlyphText(block.numerator, size);
        const denW = measureGlyphText(block.denominator, size);
        const suffixW = block.suffix ? measureGlyphText(block.suffix, size) : 0;

        const barW = Math.max(numW, denW) + 28;
        const gap = 18;
        const padX = block.boxed ? 20 : 0;
        const padY = block.boxed ? 14 : 0;
        const innerW =
          (prefixW > 0 ? prefixW + gap : 0) +
          barW +
          (suffixW > 0 ? gap + suffixW : 0);
        const innerH = Math.round(size * 1.15) + Math.round(size * 0.24) + size;
        const totalW = innerW + padX * 2;
        const totalH = innerH + padY * 2;

        const rawX =
          col === "header" && this.layoutMode === "two-column"
            ? Math.max(80, (BOARD_WIDTH - totalW) / 2)
            : baseX;
        const pos = this.resolveNonOverlappingPos(col, rawX, y, totalW, totalH);

        const contentLeft = pos.x + padX;
        const numY = pos.y + padY;
        const barY = numY + Math.round(size * 1.15);
        const denY = barY + Math.round(size * 0.24);
        const fracLeft = contentLeft + (prefixW > 0 ? prefixW + gap : 0);
        const fracCenterX = fracLeft + barW / 2;

        const pieces: LaidOutPiece[] = [];
        if (block.prefix) {
          pieces.push(
            ...generateGlyphStrokes(
              block.prefix,
              contentLeft,
              barY - Math.round(size * 0.52),
              size,
              mainColor,
              rng,
              3.8
            )
          );
        }

        pieces.push(
          ...generateGlyphStrokes(
            block.numerator,
            fracCenterX - numW / 2,
            numY,
            size,
            mainColor,
            rng,
            3.8
          ),
          {
            kind: "stroke",
            points: generateHandLine(
              fracLeft,
              barY,
              fracLeft + barW,
              barY + 1,
              1.4,
              rng
            ),
            color: mainColor,
            baseWidth: 3.5,
            speedMult: 1.5,
          },
          ...generateGlyphStrokes(
            block.denominator,
            fracCenterX - denW / 2,
            denY,
            size,
            mainColor,
            rng,
            3.8
          )
        );

        if (block.suffix) {
          pieces.push(
            ...generateGlyphStrokes(
              block.suffix,
              fracLeft + barW + gap,
              barY - Math.round(size * 0.52),
              size,
              mainColor,
              rng,
              3.8
            )
          );
        }

        if (block.boxed) {
          pieces.push(...makeBoxStrokes(pos.x, pos.y, totalW, totalH, boxColor, rng));
        }

        if (col === "header" || col === "left") {
          this.headerMaxRightX = Math.max(this.headerMaxRightX, pos.x + totalW);
        }
        this.advanceY(col, pos.y + totalH - y + 32);
        return pieces;
      }

      case "arrow": {
        const color = resolveColor(block.color ?? "white");
        const pos = this.resolveNonOverlappingPos(col, baseX + 120, y, 40, 58);
        const x = pos.x + 20;
        const y1 = pos.y;
        const y2 = pos.y + 54;
        this.advanceY(col, y2 - y + 22);

        return [
          { kind: "stroke", points: generateHandLine(x, y1, x, y2, 1.4, rng), color, baseWidth: 3.4, speedMult: 1.5 },
          { kind: "stroke", points: generateHandLine(x - 11, y2 - 14, x, y2, 1.0, rng), color, baseWidth: 3.4, speedMult: 2.0 },
          { kind: "stroke", points: generateHandLine(x + 11, y2 - 14, x, y2, 1.0, rng), color, baseWidth: 3.4, speedMult: 2.0 },
        ];
      }

      case "answer": {
        const size = 58;
        const textColor = resolveColor("white");
        const boxColor = resolveColor(block.boxColor ?? "red");
        const textW = measureGlyphText(block.text, size);
        const textH = size;
        const padX = 24;
        const padY = 14;
        const boxW = textW + padX * 2;
        const boxH = textH + padY * 2;

        const pos = this.resolveNonOverlappingPos(col, baseX, y, boxW, boxH);
        const textX = pos.x + padX;
        const textY = pos.y + padY;

        this.advanceY(col, pos.y + boxH - y + 28);
        return [
          ...generateGlyphStrokes(block.text, textX, textY, size, textColor, rng, 4.3),
          ...makeBoxStrokes(pos.x, pos.y, boxW, boxH, boxColor, rng),
        ];
      }

      case "graph": {
        const graphW = 360;
        const graphH = 300;
        const xMin = block.xMin ?? -5;
        const xMax = block.xMax ?? 5;
        const yMin = block.yMin ?? -5;
        const yMax = block.yMax ?? 5;
        const xSpan = Math.max(0.5, xMax - xMin);
        const ySpan = Math.max(0.5, yMax - yMin);

        const pos = this.resolveNonOverlappingPos(col, baseX, y, graphW, graphH);
        const gx = pos.x;
        const gy = pos.y;
        const axisColor = resolveColor("white");
        const pieces: LaidOutPiece[] = [];

        const toPxX = (mx: number) => gx + ((mx - xMin) / xSpan) * graphW;
        const toPxY = (my: number) => gy + graphH - ((my - yMin) / ySpan) * graphH;

        const zeroX = Math.max(gx + 20, Math.min(gx + graphW - 20, toPxX(0)));
        const zeroY = Math.max(gy + 20, Math.min(gy + graphH - 20, toPxY(0)));

        // X-axis + arrowhead + "x" label
        pieces.push(
          { kind: "stroke", points: generateHandLine(gx, zeroY, gx + graphW, zeroY, 1.4, rng), color: axisColor, baseWidth: 3.0, speedMult: 1.8 },
          { kind: "stroke", points: generateHandLine(gx + graphW - 10, zeroY - 7, gx + graphW, zeroY, 0.8, rng), color: axisColor, baseWidth: 2.8, speedMult: 2.2 },
          { kind: "stroke", points: generateHandLine(gx + graphW - 10, zeroY + 7, gx + graphW, zeroY, 0.8, rng), color: axisColor, baseWidth: 2.8, speedMult: 2.2 },
          ...generateGlyphStrokes("x", gx + graphW + 6, zeroY - 14, 24, axisColor, rng, 2.8)
        );

        // Y-axis + arrowhead + "y" label
        pieces.push(
          { kind: "stroke", points: generateHandLine(zeroX, gy + graphH, zeroX, gy, 1.4, rng), color: axisColor, baseWidth: 3.0, speedMult: 1.8 },
          { kind: "stroke", points: generateHandLine(zeroX - 7, gy + 10, zeroX, gy, 0.8, rng), color: axisColor, baseWidth: 2.8, speedMult: 2.2 },
          { kind: "stroke", points: generateHandLine(zeroX + 7, gy + 10, zeroX, gy, 0.8, rng), color: axisColor, baseWidth: 2.8, speedMult: 2.2 },
          ...generateGlyphStrokes("y", zeroX + 10, gy - 6, 24, axisColor, rng, 2.8)
        );

        // Subtle integer tick marks along visible axes
        const xStep = xSpan > 12 ? Math.ceil(xSpan / 8) : 1;
        for (let tx = Math.ceil(xMin); tx <= Math.floor(xMax); tx += xStep) {
          if (tx === 0) continue;
          const px = toPxX(tx);
          pieces.push({
            kind: "stroke",
            points: generateHandLine(px, zeroY - 5, px, zeroY + 5, 0.4, rng),
            color: axisColor,
            baseWidth: 2.2,
            speedMult: 3.5,
          });
        }
        const yStep = ySpan > 12 ? Math.ceil(ySpan / 8) : 1;
        for (let ty = Math.ceil(yMin); ty <= Math.floor(yMax); ty += yStep) {
          if (ty === 0) continue;
          const py = toPxY(ty);
          pieces.push({
            kind: "stroke",
            points: generateHandLine(zeroX - 5, py, zeroX + 5, py, 0.4, rng),
            color: axisColor,
            baseWidth: 2.2,
            speedMult: 3.5,
          });
        }

        // Optional shaded area under a curve (e.g. definite integrals)
        if (block.shade) {
          const shadeFn = compileMathExpression(block.shade.expr);
          const shadeColor = resolveColor(block.shade.color ?? "green");
          const sFrom = Math.max(xMin, Math.min(block.shade.from, block.shade.to));
          const sTo = Math.min(xMax, Math.max(block.shade.from, block.shade.to));
          if (sTo > sFrom) {
            const hatchCount = 16;
            for (let i = 1; i < hatchCount; i++) {
              const mx = sFrom + (i / hatchCount) * (sTo - sFrom);
              const my = shadeFn(mx);
              if (!Number.isFinite(my)) continue;
              const px = toPxX(mx);
              const pyTop = Math.max(gy, Math.min(gy + graphH, toPxY(my)));
              if (Math.abs(pyTop - zeroY) < 4) continue;
              pieces.push({
                kind: "stroke",
                points: generateHandLine(px, zeroY, px, pyTop, 0.7, rng),
                color: shadeColor,
                baseWidth: 2.2,
                speedMult: 3.8,
              });
            }
          }
        }

        // Optional dashed vertical/horizontal asymptotes
        for (const asym of block.asymptotes ?? []) {
          const asymColor = resolveColor(asym.color ?? "yellow");
          const dashCount = 9;
          if (asym.axis === "x") {
            const px = toPxX(asym.value);
            if (px < gx || px > gx + graphW) continue;
            for (let d = 0; d < dashCount; d++) {
              const yA = gy + (d / dashCount) * graphH;
              const yB = gy + ((d + 0.55) / dashCount) * graphH;
              pieces.push({
                kind: "stroke",
                points: generateHandLine(px, yA, px, yB, 0.5, rng),
                color: asymColor,
                baseWidth: 2.4,
                speedMult: 3.6,
              });
            }
            if (asym.label) {
              pieces.push(
                ...generateGlyphStrokes(asym.label, px + 6, gy + 4, 20, asymColor, rng, 2.5)
              );
            }
          } else {
            const py = toPxY(asym.value);
            if (py < gy || py > gy + graphH) continue;
            for (let d = 0; d < dashCount; d++) {
              const xA = gx + (d / dashCount) * graphW;
              const xB = gx + ((d + 0.55) / dashCount) * graphW;
              pieces.push({
                kind: "stroke",
                points: generateHandLine(xA, py, xB, py, 0.5, rng),
                color: asymColor,
                baseWidth: 2.4,
                speedMult: 3.6,
              });
            }
            if (asym.label) {
              pieces.push(
                ...generateGlyphStrokes(asym.label, gx + graphW - 56, py - 24, 20, asymColor, rng, 2.5)
              );
            }
          }
        }

        // Plot each math curve smoothly left-to-right (splitting across asymptotes / bounds)
        const curves = block.curves ?? [];
        curves.forEach((curve, idx) => {
          const evalFn = compileMathExpression(curve.expr);
          const color = resolveColor(curve.color ?? (idx === 0 ? "cyan" : "yellow"));
          const samples = 72;
          let segment: Array<[number, number]> = [];

          const flushSegment = () => {
            if (segment.length >= 2) {
              pieces.push({
                kind: "stroke",
                points: smoothPolyline(segment, 0.8, rng),
                color,
                baseWidth: 3.8,
                speedMult: 1.5,
              });
            }
            segment = [];
          };

          for (let s = 0; s <= samples; s++) {
            const mx = xMin + (s / samples) * xSpan;
            const my = evalFn(mx);
            if (!Number.isFinite(my) || my < yMin - ySpan * 0.15 || my > yMax + ySpan * 0.15) {
              flushSegment();
              continue;
            }
            const px = toPxX(mx);
            const py = Math.max(gy - 8, Math.min(gy + graphH + 8, toPxY(my)));
            if (segment.length > 0 && Math.abs(py - segment[segment.length - 1][1]) > graphH * 0.65) {
              flushSegment();
            }
            segment.push([px, py]);
          }
          flushSegment();

          if (curve.label) {
            pieces.push(
              ...generateGlyphStrokes(
                curve.label,
                gx + 10,
                gy + graphH + 16 + idx * 30,
                24,
                color,
                rng,
                2.8
              )
            );
          }
        });

        // Plot highlighted key points (roots, vertex, intercepts)
        const pts = block.points ?? [];
        for (const pt of pts) {
          const px = toPxX(pt.x);
          const py = toPxY(pt.y);
          if (px < gx - 10 || px > gx + graphW + 10 || py < gy - 10 || py > gy + graphH + 10) {
            continue;
          }
          const color = resolveColor(pt.color ?? "red");
          const dotPts: Array<[number, number]> = [];
          for (let a = 0; a <= 10; a++) {
            const ang = (a / 10) * Math.PI * 2;
            dotPts.push([px + Math.cos(ang) * 5.5, py + Math.sin(ang) * 5.5]);
          }
          pieces.push({
            kind: "stroke",
            points: smoothPolyline(dotPts, 0.4, rng),
            color,
            baseWidth: 4.2,
            speedMult: 2.5,
          });
          if (pt.label) {
            pieces.push(
              ...generateGlyphStrokes(pt.label, px + 10, py - 24, 22, color, rng, 2.7)
            );
          }
        }

        const extraLabelH = curves.filter((c) => c.label).length * 30;
        this.advanceY(col, pos.y + graphH + extraLabelH - y + 36);
        return pieces;
      }

      case "triangle": {
        const triW = 300;
        const triH = 230;
        const kind = block.kind ?? "right";
        const color = resolveColor(block.color ?? "cyan");
        const labelColor = resolveColor("white");

        const pos = this.resolveNonOverlappingPos(col, baseX + 20, y, triW, triH);
        const tx = pos.x + 48;
        const ty = pos.y + 18;
        const w = 220;
        const h = 170;

        let pA: [number, number];
        let pB: [number, number];
        let pC: [number, number];

        if (kind === "equilateral") {
          pA = [tx + w / 2, ty];
          pB = [tx, ty + h];
          pC = [tx + w, ty + h];
        } else if (kind === "isosceles") {
          pA = [tx + w / 2, ty];
          pB = [tx + 24, ty + h];
          pC = [tx + w - 24, ty + h];
        } else {
          // Classic right triangle (right angle at bottom-left pB)
          pA = [tx, ty];
          pB = [tx, ty + h];
          pC = [tx + w, ty + h];
        }

        const pieces: LaidOutPiece[] = [
          // Side A (left / vertical)
          { kind: "stroke", points: generateHandLine(pA[0], pA[1], pB[0], pB[1], 1.6, rng), color, baseWidth: 3.8, speedMult: 1.5 },
          // Side B (bottom / base)
          { kind: "stroke", points: generateHandLine(pB[0], pB[1], pC[0], pC[1], 1.6, rng), color, baseWidth: 3.8, speedMult: 1.5 },
          // Side C (hypotenuse / right)
          { kind: "stroke", points: generateHandLine(pC[0], pC[1], pA[0], pA[1], 1.6, rng), color, baseWidth: 3.8, speedMult: 1.5 },
        ];

        // Draw crisp 90-degree right-angle square at pB for right triangles
        if (kind === "right") {
          const sq = 22;
          pieces.push(
            { kind: "stroke", points: generateHandLine(pB[0], pB[1] - sq, pB[0] + sq, pB[1] - sq, 0.7, rng), color: resolveColor("red"), baseWidth: 2.8, speedMult: 2.2 },
            { kind: "stroke", points: generateHandLine(pB[0] + sq, pB[1] - sq, pB[0] + sq, pB[1], 0.7, rng), color: resolveColor("red"), baseWidth: 2.8, speedMult: 2.2 }
          );
        }

        // Optional angle arc + label at bottom-right vertex pC
        if (block.angleLabel) {
          const arcPts: Array<[number, number]> = [];
          const r = 34;
          const startAng = Math.PI;
          const endAng = Math.atan2(pA[1] - pC[1], pA[0] - pC[0]);
          const targetAng = endAng < 0 ? endAng + Math.PI * 2 : endAng;
          for (let s = 0; s <= 10; s++) {
            const ang = startAng + (s / 10) * (targetAng - startAng);
            arcPts.push([pC[0] + Math.cos(ang) * r, pC[1] + Math.sin(ang) * r]);
          }
          pieces.push(
            { kind: "stroke", points: smoothPolyline(arcPts, 0.6, rng), color: resolveColor("yellow"), baseWidth: 2.8, speedMult: 2.0 },
            ...generateGlyphStrokes(block.angleLabel, pC[0] - 68, pC[1] - 32, 26, resolveColor("yellow"), rng, 2.8)
          );
        }

        // Side labels positioned cleanly outside each edge
        if (block.sideA) {
          const lw = measureGlyphText(block.sideA, 30);
          const midX = (pA[0] + pB[0]) / 2 - lw - 16;
          const midY = (pA[1] + pB[1]) / 2 - 14;
          pieces.push(...generateGlyphStrokes(block.sideA, midX, midY, 30, labelColor, rng, 3.2));
        }
        if (block.sideB) {
          const lw = measureGlyphText(block.sideB, 30);
          const midX = (pB[0] + pC[0]) / 2 - lw / 2;
          const midY = pB[1] + 14;
          pieces.push(...generateGlyphStrokes(block.sideB, midX, midY, 30, labelColor, rng, 3.2));
        }
        if (block.sideC) {
          const midX = (pA[0] + pC[0]) / 2 + 16;
          const midY = (pA[1] + pC[1]) / 2 - 22;
          pieces.push(...generateGlyphStrokes(block.sideC, midX, midY, 30, labelColor, rng, 3.2));
        }

        this.advanceY(col, pos.y + triH - y + 28);
        return pieces;
      }

      case "numberLine": {
        const lineW = 440;
        const lineH = 128;
        const min = block.min ?? -5;
        const max = block.max !== undefined && block.max > min ? block.max : min + 10;
        const span = Math.max(1, max - min);
        const axisColor = resolveColor("white");

        const pos = this.resolveNonOverlappingPos(col, baseX, y, lineW, lineH);
        const lx = pos.x + 16;
        const usableW = lineW - 32;
        const axisY = pos.y + 62;
        const toPx = (val: number) =>
          lx + Math.max(0, Math.min(1, (val - min) / span)) * usableW;

        const pieces: LaidOutPiece[] = [
          // Main horizontal axis with arrows on both ends
          { kind: "stroke", points: generateHandLine(lx - 14, axisY, lx + usableW + 14, axisY, 1.3, rng), color: axisColor, baseWidth: 3.0, speedMult: 1.8 },
          { kind: "stroke", points: generateHandLine(lx - 4, axisY - 7, lx - 14, axisY, 0.7, rng), color: axisColor, baseWidth: 2.8, speedMult: 2.4 },
          { kind: "stroke", points: generateHandLine(lx - 4, axisY + 7, lx - 14, axisY, 0.7, rng), color: axisColor, baseWidth: 2.8, speedMult: 2.4 },
          { kind: "stroke", points: generateHandLine(lx + usableW + 4, axisY - 7, lx + usableW + 14, axisY, 0.7, rng), color: axisColor, baseWidth: 2.8, speedMult: 2.4 },
          { kind: "stroke", points: generateHandLine(lx + usableW + 4, axisY + 7, lx + usableW + 14, axisY, 0.7, rng), color: axisColor, baseWidth: 2.8, speedMult: 2.4 },
        ];

        // Integer tick marks and numeric labels
        const step = span > 12 ? Math.ceil(span / 8) : 1;
        for (let t = Math.ceil(min); t <= Math.floor(max); t += step) {
          const px = toPx(t);
          const lbl = String(t);
          const lblW = measureGlyphText(lbl, 20);
          pieces.push(
            { kind: "stroke", points: generateHandLine(px, axisY - 7, px, axisY + 7, 0.4, rng), color: axisColor, baseWidth: 2.4, speedMult: 3.5 },
            ...generateGlyphStrokes(lbl, px - lblW / 2, axisY + 14, 20, axisColor, rng, 2.4)
          );
        }

        // Bold colored solution intervals / rays
        for (const iv of block.intervals ?? []) {
          const ivColor = resolveColor(iv.color ?? "cyan");
          const x1 = iv.from !== undefined ? toPx(iv.from) : lx - 12;
          const x2 = iv.to !== undefined ? toPx(iv.to) : lx + usableW + 12;
          pieces.push({
            kind: "stroke",
            points: generateHandLine(x1, axisY, x2, axisY, 1.1, rng),
            color: ivColor,
            baseWidth: 5.6,
            speedMult: 1.6,
          });
          if (iv.from === undefined) {
            pieces.push(
              { kind: "stroke", points: generateHandLine(lx - 2, axisY - 9, lx - 14, axisY, 0.6, rng), color: ivColor, baseWidth: 3.6, speedMult: 2.2 },
              { kind: "stroke", points: generateHandLine(lx - 2, axisY + 9, lx - 14, axisY, 0.6, rng), color: ivColor, baseWidth: 3.6, speedMult: 2.2 }
            );
          }
          if (iv.to === undefined) {
            pieces.push(
              { kind: "stroke", points: generateHandLine(lx + usableW + 2, axisY - 9, lx + usableW + 14, axisY, 0.6, rng), color: ivColor, baseWidth: 3.6, speedMult: 2.2 },
              { kind: "stroke", points: generateHandLine(lx + usableW + 2, axisY + 9, lx + usableW + 14, axisY, 0.6, rng), color: ivColor, baseWidth: 3.6, speedMult: 2.2 }
            );
          }
        }

        // Open (○) or Closed (●) boundary circles
        for (const pt of block.points ?? []) {
          const px = toPx(pt.value);
          const ptColor = resolveColor(pt.color ?? "red");
          const ringPts: Array<[number, number]> = [];
          const r = 8;
          for (let a = 0; a <= 12; a++) {
            const ang = (a / 12) * Math.PI * 2;
            ringPts.push([px + Math.cos(ang) * r, axisY + Math.sin(ang) * r]);
          }
          pieces.push({
            kind: "stroke",
            points: smoothPolyline(ringPts, 0.4, rng),
            color: ptColor,
            baseWidth: pt.style === "closed" ? 4.4 : 3.4,
            speedMult: 2.4,
          });
          if (pt.style === "closed") {
            const innerPts: Array<[number, number]> = [];
            for (let a = 0; a <= 8; a++) {
              const ang = (a / 8) * Math.PI * 2;
              innerPts.push([px + Math.cos(ang) * 3.5, axisY + Math.sin(ang) * 3.5]);
            }
            pieces.push({
              kind: "stroke",
              points: smoothPolyline(innerPts, 0.3, rng),
              color: ptColor,
              baseWidth: 5.0,
              speedMult: 3.0,
            });
          }
          if (pt.label) {
            const lw = measureGlyphText(pt.label, 22);
            pieces.push(
              ...generateGlyphStrokes(pt.label, px - lw / 2, axisY - 38, 22, ptColor, rng, 2.7)
            );
          }
        }

        if (block.label) {
          pieces.push(
            ...generateGlyphStrokes(block.label, lx, pos.y + 4, 26, resolveColor("yellow"), rng, 2.9)
          );
        }

        this.advanceY(col, pos.y + lineH - y + 24);
        return pieces;
      }

      case "table": {
        const fontSize = 28;
        const headerColor = resolveColor(block.headerColor ?? "cyan");
        const cellColor = resolveColor(block.color ?? "white");
        const lineColor = resolveColor("white");
        const numCols = block.headers.length;
        const colWidths = block.headers.map((h, ci) => {
          let maxW = measureGlyphText(h, fontSize);
          for (const row of block.rows) {
            const cell = row[ci] ?? "";
            maxW = Math.max(maxW, measureGlyphText(cell, fontSize));
          }
          return Math.max(76, Math.min(180, maxW + 38));
        });

        const tableW = colWidths.reduce((a, b) => a + b, 0);
        const titleH = block.title ? 38 : 0;
        const rowH = 44;
        const tableH = titleH + rowH * (1 + block.rows.length);

        const pos = this.resolveNonOverlappingPos(col, baseX, y, tableW + 12, tableH + 10);
        const tx = pos.x + 6;
        const topY = pos.y + titleH;
        const pieces: LaidOutPiece[] = [];

        if (block.title) {
          pieces.push(
            ...generateGlyphStrokes(block.title, tx, pos.y, 26, resolveColor("yellow"), rng, 2.9)
          );
        }

        // Column X offsets
        const colX: number[] = [];
        let acc = tx;
        for (const w of colWidths) {
          colX.push(acc);
          acc += w;
        }

        // Header text
        for (let ci = 0; ci < numCols; ci++) {
          const hw = measureGlyphText(block.headers[ci], fontSize);
          pieces.push(
            ...generateGlyphStrokes(
              block.headers[ci],
              colX[ci] + (colWidths[ci] - hw) / 2,
              topY + 6,
              fontSize,
              headerColor,
              rng,
              3.2
            )
          );
        }

        // Horizontal header divider
        pieces.push({
          kind: "stroke",
          points: generateHandLine(tx, topY + rowH, tx + tableW, topY + rowH + 1, 1.3, rng),
          color: lineColor,
          baseWidth: 3.2,
          speedMult: 1.7,
        });

        // Vertical dividers between columns
        for (let ci = 1; ci < numCols; ci++) {
          pieces.push({
            kind: "stroke",
            points: generateHandLine(colX[ci], topY, colX[ci], topY + rowH * (1 + block.rows.length), 1.2, rng),
            color: lineColor,
            baseWidth: 2.6,
            speedMult: 1.9,
          });
        }

        // Row values
        block.rows.forEach((row, ri) => {
          const ry = topY + rowH * (ri + 1) + 8;
          for (let ci = 0; ci < numCols; ci++) {
            const val = row[ci] ?? "";
            if (!val) continue;
            const cw = measureGlyphText(val, fontSize);
            pieces.push(
              ...generateGlyphStrokes(
                val,
                colX[ci] + (colWidths[ci] - cw) / 2,
                ry,
                fontSize,
                cellColor,
                rng,
                3.0
              )
            );
          }
        });

        this.advanceY(col, pos.y + tableH - y + 30);
        return pieces;
      }

      case "circle": {
        const boxW = 320;
        const boxH = 276;
        const r = 92;
        const color = resolveColor(block.color ?? "cyan");
        const labelColor = resolveColor("white");

        const pos = this.resolveNonOverlappingPos(col, baseX + 10, y, boxW, boxH);
        const cx = pos.x + boxW / 2;
        const cy = pos.y + boxH / 2;
        const pieces: LaidOutPiece[] = [];

        // Optional Unit Circle coordinate axes
        if (block.showAxes) {
          const axisLen = r + 28;
          pieces.push(
            { kind: "stroke", points: generateHandLine(cx - axisLen, cy, cx + axisLen, cy, 1.0, rng), color: labelColor, baseWidth: 2.2, speedMult: 2.2 },
            { kind: "stroke", points: generateHandLine(cx, cy + axisLen, cx, cy - axisLen, 1.0, rng), color: labelColor, baseWidth: 2.2, speedMult: 2.2 }
          );
        }

        // Smooth hand-drawn circle
        const circlePts: Array<[number, number]> = [];
        const segs = 32;
        for (let s = 0; s <= segs; s++) {
          const ang = (s / segs) * Math.PI * 2;
          circlePts.push([cx + Math.cos(ang) * r, cy - Math.sin(ang) * r]);
        }
        pieces.push({
          kind: "stroke",
          points: smoothPolyline(circlePts, 1.2, rng),
          color,
          baseWidth: 3.8,
          speedMult: 1.5,
        });

        // Center dot
        const centerPts: Array<[number, number]> = [];
        for (let a = 0; a <= 8; a++) {
          const ang = (a / 8) * Math.PI * 2;
          centerPts.push([cx + Math.cos(ang) * 3.5, cy + Math.sin(ang) * 3.5]);
        }
        pieces.push({
          kind: "stroke",
          points: smoothPolyline(centerPts, 0.3, rng),
          color: labelColor,
          baseWidth: 4.0,
          speedMult: 3.0,
        });

        // Optional diameter line
        if (block.diameterLabel) {
          pieces.push({
            kind: "stroke",
            points: generateHandLine(cx - r, cy, cx + r, cy, 1.2, rng),
            color: resolveColor("yellow"),
            baseWidth: 3.0,
            speedMult: 1.8,
          });
          const dw = measureGlyphText(block.diameterLabel, 24);
          pieces.push(
            ...generateGlyphStrokes(block.diameterLabel, cx - dw / 2, cy - 30, 24, resolveColor("yellow"), rng, 2.8)
          );
        }

        // Optional radius + angle arc
        if (block.radiusLabel || block.angleDeg !== undefined) {
          const deg = block.angleDeg ?? 35;
          const rad = (deg * Math.PI) / 180;
          const rx = cx + Math.cos(rad) * r;
          const ry = cy - Math.sin(rad) * r;
          pieces.push({
            kind: "stroke",
            points: generateHandLine(cx, cy, rx, ry, 1.0, rng),
            color: resolveColor("yellow"),
            baseWidth: 3.2,
            speedMult: 1.8,
          });

          if (block.radiusLabel) {
            const midX = (cx + rx) / 2 - 12;
            const midY = (cy + ry) / 2 - 26;
            pieces.push(
              ...generateGlyphStrokes(block.radiusLabel, midX, midY, 24, resolveColor("yellow"), rng, 2.8)
            );
          }

          if (block.angleLabel && block.angleDeg !== undefined) {
            const arcR = 30;
            const arcPts: Array<[number, number]> = [];
            for (let s = 0; s <= 10; s++) {
              const a = (s / 10) * rad;
              arcPts.push([cx + Math.cos(a) * arcR, cy - Math.sin(a) * arcR]);
            }
            pieces.push({
              kind: "stroke",
              points: smoothPolyline(arcPts, 0.5, rng),
              color: resolveColor("red"),
              baseWidth: 2.8,
              speedMult: 2.2,
            });
            const midAng = rad / 2;
            pieces.push(
              ...generateGlyphStrokes(
                block.angleLabel,
                cx + Math.cos(midAng) * (arcR + 10),
                cy - Math.sin(midAng) * (arcR + 10) - 12,
                22,
                resolveColor("red"),
                rng,
                2.6
              )
            );
          }
        }

        // Circumference points
        for (const pt of block.points ?? []) {
          const rad = (pt.angleDeg * Math.PI) / 180;
          const px = cx + Math.cos(rad) * r;
          const py = cy - Math.sin(rad) * r;
          const ptColor = resolveColor(pt.color ?? "red");
          const dotPts: Array<[number, number]> = [];
          for (let a = 0; a <= 10; a++) {
            const ang = (a / 10) * Math.PI * 2;
            dotPts.push([px + Math.cos(ang) * 5, py + Math.sin(ang) * 5]);
          }
          pieces.push({
            kind: "stroke",
            points: smoothPolyline(dotPts, 0.3, rng),
            color: ptColor,
            baseWidth: 4.0,
            speedMult: 2.8,
          });
          if (pt.label) {
            const lw = measureGlyphText(pt.label, 20);
            const offsetX = Math.cos(rad) >= 0 ? 12 : -lw - 12;
            const offsetY = Math.sin(rad) >= 0 ? -24 : 8;
            pieces.push(
              ...generateGlyphStrokes(pt.label, px + offsetX, py + offsetY, 20, ptColor, rng, 2.5)
            );
          }
        }

        this.advanceY(col, pos.y + boxH - y + 26);
        return pieces;
      }

      case "matrix": {
        const size = 38;
        const mainColor = resolveColor(block.color ?? "white");
        const numRows = block.rows.length;
        const numCols = Math.max(...block.rows.map((r) => r.length));
        const colWidths: number[] = [];
        for (let ci = 0; ci < numCols; ci++) {
          let maxW = 28;
          for (const row of block.rows) {
            maxW = Math.max(maxW, measureGlyphText(row[ci] ?? "", size));
          }
          colWidths.push(maxW + 36);
        }

        const prefixW = block.prefix ? measureGlyphText(block.prefix, size) : 0;
        const suffixW = block.suffix ? measureGlyphText(block.suffix, size) : 0;
        const gap = 18;
        const bracketPad = 20;
        const innerW = colWidths.reduce((a, b) => a + b, 0);
        const rowH = Math.round(size * 1.42);
        const matH = numRows * rowH + 16;
        const padX = block.boxed ? 20 : 0;
        const padY = block.boxed ? 14 : 0;
        const contentW =
          (prefixW > 0 ? prefixW + gap : 0) +
          bracketPad * 2 +
          innerW +
          (suffixW > 0 ? gap + suffixW : 0);
        const totalW = contentW + padX * 2;
        const totalH = matH + padY * 2;

        const pos = this.resolveNonOverlappingPos(col, baseX, y, totalW, totalH);
        const pieces: LaidOutPiece[] = [];
        const contentX = pos.x + padX;
        const contentY = pos.y + padY;
        const midY = contentY + matH / 2 - size * 0.5;
        const leftBracketX = contentX + (prefixW > 0 ? prefixW + gap : 0);
        const rightBracketX = leftBracketX + bracketPad * 2 + innerW;
        const isDet = block.brackets === "det";
        const lip = isDet ? 0 : 16;

        if (block.prefix) {
          pieces.push(
            ...generateGlyphStrokes(block.prefix, contentX, midY, size, mainColor, rng, 3.6)
          );
        }

        // Left bracket ([ or |)
        pieces.push({
          kind: "stroke",
          points: generateHandLine(leftBracketX, contentY, leftBracketX, contentY + matH, 1.2, rng),
          color: mainColor,
          baseWidth: 4.0,
          speedMult: 1.7,
        });
        if (!isDet) {
          pieces.push(
            { kind: "stroke", points: generateHandLine(leftBracketX, contentY, leftBracketX + lip, contentY, 0.6, rng), color: mainColor, baseWidth: 3.8, speedMult: 2.2 },
            { kind: "stroke", points: generateHandLine(leftBracketX, contentY + matH, leftBracketX + lip, contentY + matH, 0.6, rng), color: mainColor, baseWidth: 3.8, speedMult: 2.2 }
          );
        }

        // Matrix entries row by row
        block.rows.forEach((row, ri) => {
          let cx = leftBracketX + bracketPad;
          const ry = contentY + 10 + ri * rowH;
          for (let ci = 0; ci < numCols; ci++) {
            const val = row[ci] ?? "";
            if (val) {
              const vw = measureGlyphText(val, size);
              pieces.push(
                ...generateGlyphStrokes(val, cx + (colWidths[ci] - vw) / 2, ry, size, mainColor, rng, 3.5)
              );
            }
            cx += colWidths[ci];
          }
        });

        // Right bracket (] or |)
        pieces.push({
          kind: "stroke",
          points: generateHandLine(rightBracketX, contentY, rightBracketX, contentY + matH, 1.2, rng),
          color: mainColor,
          baseWidth: 4.0,
          speedMult: 1.7,
        });
        if (!isDet) {
          pieces.push(
            { kind: "stroke", points: generateHandLine(rightBracketX - lip, contentY, rightBracketX, contentY, 0.6, rng), color: mainColor, baseWidth: 3.8, speedMult: 2.2 },
            { kind: "stroke", points: generateHandLine(rightBracketX - lip, contentY + matH, rightBracketX, contentY + matH, 0.6, rng), color: mainColor, baseWidth: 3.8, speedMult: 2.2 }
          );
        }

        if (block.suffix) {
          pieces.push(
            ...generateGlyphStrokes(block.suffix, rightBracketX + gap, midY, size, mainColor, rng, 3.6)
          );
        }

        if (block.boxed) {
          pieces.push(
            ...makeBoxStrokes(
              pos.x,
              pos.y,
              totalW,
              totalH,
              resolveColor(block.boxColor ?? "red"),
              rng
            )
          );
        }

        this.advanceY(col, pos.y + totalH - y + 30);
        return pieces;
      }
    }
  }
}
