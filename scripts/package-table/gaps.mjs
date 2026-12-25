/** The rows of a `results.json` that fail on workerd. */
export function failingRows(results) {
  return results.packages.filter(row => row.summary?.workerd === 'fail');
}

/** How many of the errors in a JSON report of `check` have a fix. */
export function coverageOf(report) {
  const errors = report.targets[0].findings.filter(finding => finding.level === 'error');
  return { errors: errors.length, fixed: errors.filter(finding => finding.suggestion).length };
}

/** The report of the script, from one `{ name, errors, fixed }` or `{ name, problem }` per row. */
export function formatGaps(rows) {
  const line = row => `  ${row.name}: ${row.fixed} of ${row.errors} errors have a fix`;
  const groups = [
    ['No suggested fix', rows.filter(row => row.fixed === 0).map(line)],
    ['Partly covered', rows.filter(row => row.fixed > 0 && row.fixed < row.errors).map(line)],
    ['Not checked', rows.filter(row => row.problem).map(row => `  ${row.name}: ${row.problem}`)],
  ];
  const text = groups.map(([title, lines]) => `${title} (${lines.length})\n${lines.join('\n')}`);
  return `${rows.length} rows fail on workerd\n\n${text.join('\n\n')}`;
}

/** One row of the report, from what `edgefit check --format json` printed. */
export function rowResult(name, { stdout, stderr }) {
  try {
    return { name, ...coverageOf(JSON.parse(stdout)) };
  } catch {
    return { name, problem: stderr.trim().split('\n')[0] || 'no result' };
  }
}
