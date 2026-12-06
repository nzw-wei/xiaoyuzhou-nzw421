/* ================================================================
 * ttf-glyph.js —— 极简 TrueType 字形解析器（只为本项目的图形验证码服务）
 * 项目：小宇宙 App 模仿（网页设计与开发三级项目）
 * 作者：倪紫微    学号：24002120421
 * 本次修改：2026-12-06 | 大模型：Kimi-K3.1-Pro
 * 创建时间：2026-11-29 14:40
 *
 * 为什么需要它：
 *   验证码如果用 <text> 直接写字符，前端拿到的 SVG 是明文，任何人都能
 *   base64 解码后读出答案，验证码形同虚设。改成 <path> 轮廓后，答案只
 *   以几何图形形式存在，反推成本极高。
 *
 * 实现范围（够用即可，不做完整字体引擎）：
 *   - 解析 TTF 的 head / maxp / hhea / hmtx / loca / glyf / cmap(format 4) 表；
 *   - 支持复合字形的 dx/dy 平移（Arial 的数字与字母基本都需要）；
 *   - 输出每个字符的轮廓路径（M/L/Q/Z 指令），供拼装成 SVG path。
 *
 * 不含：字距微调（kerning）、hinting、CFF（.otf）字体。
 * ================================================================ */

'use strict';

const ni_fs = require('node:fs');

/* ---------------- 读取大端整数 ---------------- */
function ni_U8(ni_buf, ni_p) { return ni_buf.readUInt8(ni_p); }
function ni_U16(ni_buf, ni_p) { return ni_buf.readUInt16BE(ni_p); }
function ni_I16(ni_buf, ni_p) { return ni_buf.readInt16BE(ni_p); }
function ni_U32(ni_buf, ni_p) { return ni_buf.readUInt32BE(ni_p); }

/* ---------------- 字体对象 ---------------- */
function ni_LoadFont(ni_Path) {
  const ni_Buf = ni_fs.readFileSync(ni_Path);

  /* 优先读 ttcff00 以外的标准 sfnt 头 */
  const ni_Tag = ni_Buf.toString('ascii', 0, 4);
  let ni_Base = 0;
  if (ni_Tag === 'ttcf') {
    /* 字体集：取第一个字体 */
    ni_Base = ni_U32(ni_Buf, 12);
  }

  const ni_NumTables = ni_U16(ni_Buf, ni_Base + 4);
  const ni_Tables = {};

  for (let ni_I = 0; ni_I < ni_NumTables; ni_I++) {
    const ni_Rec = ni_Base + 12 + ni_I * 16;
    const ni_Name = ni_Buf.toString('ascii', ni_Rec, ni_Rec + 4);
    ni_Tables[ni_Name] = {
      offset: ni_U32(ni_Buf, ni_Rec + 8),
      length: ni_U32(ni_Buf, ni_Rec + 12)
    };
  }

  if (!ni_Tables.glyf || !ni_Tables.loca || !ni_Tables.cmap) {
    throw new Error('该字体不含 TrueType 轮廓或是 CFF 字体，暂不支持：' + ni_Path);
  }

  const ni_Head = ni_Tables.head.offset;
  const ni_UnitsPerEm = ni_U16(ni_Buf, ni_Head + 18);
  const ni_IndexToLocFormat = ni_I16(ni_Buf, ni_Head + 50);

  const ni_Maxp = ni_Tables.maxp.offset;
  const ni_NumGlyphs = ni_U16(ni_Buf, ni_Maxp + 4);

  const ni_Hhea = ni_Tables.hhea.offset;
  const ni_NumHMetrics = ni_U16(ni_Buf, ni_Hhea + 34);

  /* loca：每个字形的偏移表 */
  const ni_Loca = ni_Tables.loca.offset;
  function ni_GlyphOffset(ni_Gid) {
    if (ni_IndexToLocFormat === 0) {
      return ni_U16(ni_Buf, ni_Loca + ni_Gid * 2) * 2;
    }
    return ni_U32(ni_Buf, ni_Loca + ni_Gid * 4);
  }

  /* hmtx：横向宽度 */
  const ni_Hmtx = ni_Tables.hmtx.offset;
  function ni_Advance(ni_Gid) {
    const ni_Idx = Math.min(ni_Gid, ni_NumHMetrics - 1);
    return ni_U16(ni_Buf, ni_Hmtx + ni_Idx * 4);
  }

  /* cmap：Unicode → 字形编号，取 format 4 子表 */
  const ni_Cmap = ni_Tables.cmap.offset;
  const ni_CmapCount = ni_U16(ni_Buf, ni_Cmap + 2);
  let ni_Sub = -1;
  for (let ni_I = 0; ni_I < ni_CmapCount; ni_I++) {
    const ni_Rec = ni_Cmap + 4 + ni_I * 8;
    const ni_Platform = ni_U16(ni_Buf, ni_Rec);
    const ni_Encoding = ni_U16(ni_Buf, ni_Rec + 2);
    const ni_Offset = ni_U32(ni_Buf, ni_Rec + 4);
    if (ni_Platform === 3 && ni_Encoding === 1) { ni_Sub = ni_Cmap + ni_Offset; break; }
    if (ni_Platform === 0 && ni_Sub < 0) ni_Sub = ni_Cmap + ni_Offset;
  }
  if (ni_Sub < 0) throw new Error('字体不含可用的 cmap 子表');

  const ni_SegCountX2 = ni_U16(ni_Buf, ni_Sub + 6);
  const ni_SegCount = ni_SegCountX2 / 2;
  const ni_EndBase = ni_Sub + 14;
  const ni_StartBase = ni_EndBase + ni_SegCountX2 + 2;
  const ni_DeltaBase = ni_StartBase + ni_SegCountX2;
  const ni_RangeBase = ni_DeltaBase + ni_SegCountX2;

  function ni_CharToGlyph(ni_CodePoint) {
    for (let ni_I = 0; ni_I < ni_SegCount; ni_I++) {
      const ni_End = ni_U16(ni_Buf, ni_EndBase + ni_I * 2);
      if (ni_CodePoint > ni_End) continue;
      const ni_Start = ni_U16(ni_Buf, ni_StartBase + ni_I * 2);
      if (ni_CodePoint < ni_Start) return 0;

      const ni_Delta = ni_I16(ni_Buf, ni_DeltaBase + ni_I * 2);
      const ni_RangeOffset = ni_U16(ni_Buf, ni_RangeBase + ni_I * 2);

      if (ni_RangeOffset === 0) {
        return (ni_CodePoint + ni_Delta) & 0xFFFF;
      }
      const ni_Addr = ni_RangeBase + ni_I * 2 + ni_RangeOffset + (ni_CodePoint - ni_Start) * 2;
      const ni_Gid = ni_U16(ni_Buf, ni_Addr);
      return ni_Gid === 0 ? 0 : (ni_Gid + ni_Delta) & 0xFFFF;
    }
    return 0;
  }

  /* glyf：解析单个字形的轮廓，返回 SVG path 片段清单 */
  const ni_Glyf = ni_Tables.glyf.offset;

  function ni_ParseSimpleGlyph(ni_DataOff, ni_DataEnd) {
    let ni_P = ni_DataOff;
    const ni_ContourCount = ni_I16(ni_Buf, ni_P);
    ni_P += 10; /* numberOfContours(2) + xMin/yMin/xMax/yMax(8) */

    const ni_EndPts = [];
    for (let ni_I = 0; ni_I < ni_ContourCount; ni_I++) {
      ni_EndPts.push(ni_U16(ni_Buf, ni_P));
      ni_P += 2;
    }

    const ni_InsLen = ni_U16(ni_Buf, ni_P);
    ni_P += 2 + ni_InsLen;

    const ni_PointCount = ni_ContourCount ? ni_EndPts[ni_EndPts.length - 1] + 1 : 0;
    const ni_Flags = [];
    const ni_Xs = [];
    const ni_Ys = [];

    /* 读 flags（支持重复标志） */
    while (ni_Flags.length < ni_PointCount) {
      const ni_Flag = ni_U8(ni_Buf, ni_P++);
      ni_Flags.push(ni_Flag);
      if (ni_Flag & 0x08) {
        const ni_Repeat = ni_U8(ni_Buf, ni_P++);
        for (let ni_R = 0; ni_R < ni_Repeat; ni_R++) ni_Flags.push(ni_Flag);
      }
    }

    /* 读 x 坐标（增量编码） */
    let ni_X = 0;
    for (let ni_I = 0; ni_I < ni_PointCount; ni_I++) {
      const ni_F = ni_Flags[ni_I];
      if (ni_F & 0x02) {
        const ni_Dx = ni_U8(ni_Buf, ni_P++);
        ni_X += (ni_F & 0x10) ? ni_Dx : -ni_Dx;
      } else if (!(ni_F & 0x10)) {
        ni_X += ni_I16(ni_Buf, ni_P);
        ni_P += 2;
      }
      ni_Xs.push(ni_X);
    }

    /* 读 y 坐标 */
    let ni_Y = 0;
    for (let ni_I = 0; ni_I < ni_PointCount; ni_I++) {
      const ni_F = ni_Flags[ni_I];
      if (ni_F & 0x04) {
        const ni_Dy = ni_U8(ni_Buf, ni_P++);
        ni_Y += (ni_F & 0x20) ? ni_Dy : -ni_Dy;
      } else if (!(ni_F & 0x20)) {
        ni_Y += ni_I16(ni_Buf, ni_P);
        ni_P += 2;
      }
      ni_Ys.push(ni_Y);
    }

    /* 组装路径：TrueType 允许二次贝塞尔（控制点在曲线上/外） */
    const ni_Path = [];
    let ni_StartPt = 0;

    for (let ni_C = 0; ni_C < ni_ContourCount; ni_C++) {
      const ni_EndPt = ni_EndPts[ni_C];
      const ni_Pts = [];
      for (let ni_I = ni_StartPt; ni_I <= ni_EndPt; ni_I++) {
        ni_Pts.push({ x: ni_Xs[ni_I], y: ni_Ys[ni_I], on: !!(ni_Flags[ni_I] & 0x01) });
      }
      ni_StartPt = ni_EndPt + 1;
      if (!ni_Pts.length) continue;

      /* 找起点：优先选曲线上的点 */
      let ni_StartIdx = ni_Pts.findIndex(function (ni_Pt) { return ni_Pt.on; });
      if (ni_StartIdx < 0) ni_StartIdx = 0;

      const ni_Rot = ni_Pts.slice(ni_StartIdx).concat(ni_Pts.slice(0, ni_StartIdx));
      const ni_First = ni_Rot[0];

      /* 若起点不在曲线上，取首尾中点作为起点 */
      let ni_Origin;
      if (ni_First.on) {
        ni_Origin = ni_First;
      } else {
        const ni_Last = ni_Rot[ni_Rot.length - 1];
        ni_Origin = { x: (ni_First.x + ni_Last.x) / 2, y: (ni_First.y + ni_Last.y) / 2 };
      }
      ni_Path.push('M' + ni_Origin.x + ',' + ni_Origin.y);

      let ni_Prev = ni_Origin;
      let ni_Ctrl = null;

      for (let ni_I = ni_First.on ? 1 : 0; ni_I <= ni_Rot.length; ni_I++) {
        const ni_Pt = ni_Rot[ni_I % ni_Rot.length];
        if (ni_Pt.on) {
          if (ni_Ctrl) {
            ni_Path.push('Q' + ni_Ctrl.x + ',' + ni_Ctrl.y + ' ' + ni_Pt.x + ',' + ni_Pt.y);
            ni_Ctrl = null;
          } else {
            ni_Path.push('L' + ni_Pt.x + ',' + ni_Pt.y);
          }
          ni_Prev = ni_Pt;
        } else if (ni_Ctrl) {
          const ni_Mid = { x: (ni_Ctrl.x + ni_Pt.x) / 2, y: (ni_Ctrl.y + ni_Pt.y) / 2 };
          ni_Path.push('Q' + ni_Ctrl.x + ',' + ni_Ctrl.y + ' ' + ni_Mid.x + ',' + ni_Mid.y);
          ni_Ctrl = ni_Pt;
          ni_Prev = ni_Mid;
        } else {
          ni_Ctrl = ni_Pt;
        }
      }
      if (ni_Ctrl) {
        ni_Path.push('Q' + ni_Ctrl.x + ',' + ni_Ctrl.y + ' ' + ni_Origin.x + ',' + ni_Origin.y);
      }
      ni_Path.push('Z');
    }

    return ni_Path;
  }

  /* 复合字形：多个部件 + 平移（本项目只处理 XY_OFFSET 标志） */
  function ni_ParseCompositeGlyph(ni_DataOff, ni_Depth) {
    if (ni_Depth > 4) return [];
    let ni_P = ni_DataOff + 10;
    let ni_Done = false;
    const ni_Out = [];

    while (!ni_Done) {
      const ni_Flags = ni_U16(ni_Buf, ni_P);
      const ni_Gid = ni_U16(ni_Buf, ni_P + 2);
      ni_P += 4;

      let ni_Dx = 0;
      let ni_Dy = 0;

      if (ni_Flags & 0x0001) { /* ARG_1_AND_2_ARE_WORDS */
        if (ni_Flags & 0x0002) { ni_Dx = ni_I16(ni_Buf, ni_P); ni_Dy = ni_I16(ni_Buf, ni_P + 2); }
        else { ni_Dx = ni_U16(ni_Buf, ni_P); ni_Dy = ni_U16(ni_Buf, ni_P + 2); }
        ni_P += 4;
      } else {
        if (ni_Flags & 0x0002) { ni_Dx = ni_Buf.readInt8(ni_P); ni_Dy = ni_Buf.readInt8(ni_P + 1); }
        else { ni_Dx = ni_U8(ni_Buf, ni_P); ni_Dy = ni_U8(ni_Buf, ni_P + 1); }
        ni_P += 2;
      }

      if (ni_Flags & 0x0008) ni_P += 2;                        /* WE_HAVE_A_SCALE */
      else if (ni_Flags & 0x0040) ni_P += 4;                   /* WE_HAVE_AN_X_AND_Y_SCALE */
      else if (ni_Flags & 0x0080) ni_P += 8;                   /* WE_HAVE_A_TWO_BY_TWO */

      const ni_SubPath = ni_GlyphPath(ni_Gid, ni_Depth + 1);
      ni_SubPath.forEach(function (ni_Cmd) {
        ni_Out.push(ni_Shift(ni_Cmd, ni_Dx, ni_Dy));
      });

      if (!(ni_Flags & 0x0020)) ni_Done = true; /* MORE_COMPONENTS */
    }
    return ni_Out;
  }

  /* 给一条路径指令加上平移量 */
  function ni_Shift(ni_Cmd, ni_Dx, ni_Dy) {
    const ni_Type = ni_Cmd.charAt(0);
    let ni_Nums;
    try {
      ni_Nums = ni_Cmd.slice(1).match(/-?\d+(?:\.\d+)?/g) || [];
    } catch (ni_e) {
      return ni_Cmd;
    }
    if (!ni_Nums.length) return ni_Cmd;

    if (ni_Type === 'M' || ni_Type === 'L') {
      return ni_Type + (parseFloat(ni_Nums[0]) + ni_Dx) + ',' + (parseFloat(ni_Nums[1]) + ni_Dy);
    }
    if (ni_Type === 'Q') {
      return 'Q' + (parseFloat(ni_Nums[0]) + ni_Dx) + ',' + (parseFloat(ni_Nums[1]) + ni_Dy) +
        ' ' + (parseFloat(ni_Nums[2]) + ni_Dx) + ',' + (parseFloat(ni_Nums[3]) + ni_Dy);
    }
    return ni_Cmd;
  }

  const ni_GlyphCache = new Map();

  function ni_GlyphPath(ni_Gid, ni_Depth) {
    const ni_Key = ni_Gid + '_' + (ni_Depth || 0);
    if (ni_GlyphCache.has(ni_Key)) return ni_GlyphCache.get(ni_Key);

    const ni_Start = ni_GlyphOffset(ni_Gid);
    const ni_End = ni_GlyphOffset(ni_Gid + 1);
    if (ni_Start >= ni_End) {
      ni_GlyphCache.set(ni_Key, []);
      return [];
    }

    const ni_Abs = ni_Glyf + ni_Start;
    const ni_Contours = ni_I16(ni_Buf, ni_Abs);

    let ni_Path;
    if (ni_Contours >= 0) {
      ni_Path = ni_ParseSimpleGlyph(ni_Abs);
    } else {
      ni_Path = ni_ParseCompositeGlyph(ni_Abs, ni_Depth || 0);
    }

    ni_GlyphCache.set(ni_Key, ni_Path);
    return ni_Path;
  }

  return {
    unitsPerEm: ni_UnitsPerEm,
    /* 返回 { path: 'M...Z', advance: 字体单位宽度 } */
    glyphForChar: function (ni_Char) {
      const ni_Code = ni_Char.codePointAt(0);
      const ni_Gid = ni_CharToGlyph(ni_Code);
      const ni_Path = ni_GlyphPath(ni_Gid, 0);
      return {
        path: ni_Path.join(''),
        advance: ni_Advance(ni_Gid)
      };
    }
  };
}

module.exports = { niLoadFont: ni_LoadFont };
