// タグを含む辞書のキー（"… <a>Learn more</a>."）の訳文の検査。scripts/validate.mjs から使う。
// content.jsは既存の要素を並べ替えず、タグの外側のテキストノードとタグの中の文字だけを書き換えるため、
// 原文に文字がない位置に訳文が文字を足すと、書き込み先がなく文全体が訳されない（content.jsのtranslateMixedContent）

// content.jsのINLINE_TAG_PATTERNと揃える
export const INLINE_TAG_PATTERN = /<([a-z]+)>([^<]*)<\/\1>/g;

// content.jsが書き込む、最初のタグの前・タグ同士の間・最後のタグの後の文字列
function textGaps(text) {
  const gaps = [];
  let start = 0;
  for (const match of text.matchAll(INLINE_TAG_PATTERN)) {
    gaps.push(text.slice(start, match.index));
    start = match.index + match[0].length;
  }
  gaps.push(text.slice(start));
  return gaps;
}

// タグの種類・順序の一致を確認した後に呼ぶ。原文に空白があれば書き込み先に
// なる場合があるので、完全に空の区間に空白以外を追加した場合だけを検出する。
// content.jsはキーの前後の空白を削る（normalizeText）ため、文の先頭・末尾に空白だけの
// テキストノードがあるページでも、キーではその区間が空になる。辞書からはどちらか分からないので、
// 書き込み先がない側（空白のノードもない）とみなして検出する
export function missingTextTargets(source, translation) {
  const original = textGaps(source);
  const translated = textGaps(translation);
  const positions = [];
  for (const [i, gap] of original.entries()) {
    if (gap !== '' || !translated[i].trim()) continue;
    if (i === 0) positions.push('before the first inline tag');
    else if (i === original.length - 1) positions.push('after the last inline tag');
    else positions.push(`between inline tags ${i} and ${i + 1}`);
  }
  return positions;
}
