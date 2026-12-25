export interface TableRow {
  name: string;
  summary?: Record<string, string | undefined>;
}

export interface Coverage {
  name: string;
  errors?: number;
  fixed?: number;
  problem?: string;
}

export function failingRows(results: { packages: TableRow[] }): TableRow[];
export function coverageOf(report: { targets: { findings: object[] }[] }): {
  errors: number;
  fixed: number;
};
export function formatGaps(rows: Coverage[]): string;

export function rowResult(name: string, run: { stdout: string; stderr: string }): Coverage;
