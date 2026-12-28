// 変数入りのキー（"Export … for <strong>@{user}</strong>."）の検査。scripts/validate.mjs から使う。
// shared.jsのVARIABLE_PATTERNと揃える
export const VARIABLE_PATTERN = /\{(user|owner|repo|email|phone|key|category|app|team|token|branch|date|count)([2-9]?)\}/g;

// 対応していない変数（"{name}"）も含めて取り出す。訳文だけに書かれていると、そのまま画面に出るため
function variablesOf(text) {
  return [...new Set(text.match(/\{[^{}]*\}/g))].sort();
}

// 問題があれば、原因を英語で返す（検証スクリプトのエラー文に続ける）。なければ空の配列
export function variableErrors(source, translation) {
  const errors = [];
  const unknown = variablesOf(source.replace(VARIABLE_PATTERN, ''));
  if (unknown.length > 0) errors.push(`source uses unsupported variable(s): ${unknown.join(', ')}`);
  const expected = variablesOf(source);
  if (expected.length > 0) {
    // 固定の文言がないキーは、名前だけの表示にも一致してしまう
    const fixedTexts = source.replace(VARIABLE_PATTERN, '').split(/<\/?[a-z]+>/);
    if (!fixedTexts.some((text) => /[A-Za-z]/.test(text))) errors.push('source must contain fixed text besides variables');
  }
  if (variablesOf(translation).join() !== expected.join()) {
    errors.push(`translation must use the same variables as the source (${expected.join(', ') || 'none'})`);
  }
  return errors;
}
