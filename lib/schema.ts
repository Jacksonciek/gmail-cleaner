import { z } from "zod";

/**
 * Format empat file di folder data/:
 *   scan.json       ditulis Claude di Fase 1
 *   decisions.json  ditulis dashboard waktu tombol simpan ditekan
 *   report.json     ditulis Claude selama Fase 2
 *   progress.json   ditulis dashboard selama user menghapus sendiri di Gmail
 * Contoh isi scan.json ada di sample/scan.json.
 */

const count = z.number().int().nonnegative();
const day = z.iso.date();
const timestamp = z.iso.datetime({ offset: true });

export const CATEGORIES = [
  "promo",
  "newsletter",
  "sosial",
  "notifikasi",
  "transaksi",
  "lainnya",
] as const;

export const CHOICES = ["unsub", "keep", "spam"] as const;
export type Choice = (typeof CHOICES)[number];

/** Penilaian Claude: aman dihapus, dicek dulu, atau sebaiknya disimpan. */
export const VERDICTS = ["hapus", "cek", "simpan"] as const;
export type Verdict = (typeof VERDICTS)[number];

export const senderSchema = z.strictObject({
  /**
   * Pakai alamat emailnya. Kalau dipecah per periode, bagian terbaru tetap
   * pakai alamat, bagian lama ditambah periodenya: "a@b.example#2021-2022".
   */
  id: z.string().min(1),
  name: z.string().min(1),
  address: z.string().min(1),
  category: z.enum(CATEGORIES),
  /** Jumlah thread 90 hari terakhir. */
  count90d: count,
  /** Berapa dari count90d yang masih UNREAD. */
  unread90d: count,
  /**
   * Semua thread dari alamat ini sepanjang waktu, termasuk yang sudah diarsip.
   * null kalau belum dihitung sampai habis.
   */
  countAll: count.nullable(),
  /** Perkiraan dari contoh email, cuma diisi kalau countAll null. */
  countEstimate: count.optional(),
  /**
   * Cuma email di rentang tanggal ini. Dipakai buat memecah pengirim yang rame,
   * supaya email lamanya bisa dihapus tanpa menyentuh yang baru. Artinya sama
   * dengan pencarian Gmail: after ikut dihitung, before nggak.
   */
  range: z
    .strictObject({ after: day.nullable(), before: day.nullable() })
    .optional(),
  /** Untuk bagian lama dari pengirim yang dipecah, hari terakhir periodenya. */
  lastAt: day,
  /** Satu contoh subjek, boleh kosong. Samarkan kode OTP dan nomor rekening. */
  sampleSubject: z.string(),
  recommendation: z.enum(CHOICES),
  /** Satu kalimat pendek, kenapa direkomendasikan begitu. */
  reason: z.string().min(1),
  /** Cuma saran, yang mencentang tetap user. Diisi kalau user minta pendapat. */
  verdict: z.enum(VERDICTS).optional(),
  /** Nama kelompok di dashboard, misalnya "Belanja". Tanpa ini dipakai category. */
  topic: z.string().min(1).optional(),
});
export type Sender = z.infer<typeof senderSchema>;

export const scanSchema = z
  .strictObject({
    scanId: z.string().min(1),
    scannedAt: timestamp,
    /** false kalau scan berhenti sebelum semua halaman terbaca. */
    complete: z.boolean(),
    /** Apa yang dibaca dan apa yang belum. */
    coverage: z.string().min(1),
    /** Thread yang pesan terbarunya sebelum tanggal ini boleh diarsip. */
    cutoffDate: day,
    /** null kalau angkanya nggak bisa dipastikan. */
    inbox: z.strictObject({
      total: count.nullable(),
      unread: count.nullable(),
      toArchive: count.nullable(),
    }),
    senders: z.array(senderSchema),
    labels: z.array(
      z.strictObject({
        name: z.string().min(1),
        description: z.string().min(1),
        count: count.nullable(),
      }),
    ),
  })
  .superRefine((scan, ctx) => {
    const seen = new Set<string>();
    const perAddress = Map.groupBy(scan.senders, (s) => s.address);
    scan.senders.forEach((sender, i) => {
      // Tanpa rentang, menghapus satu bagian ikut menghapus bagian lainnya.
      if (!sender.range && perAddress.get(sender.address)!.length > 1) {
        ctx.addIssue({
          code: "custom",
          path: ["senders", i, "range"],
          message: `"${sender.address}" muncul lebih dari sekali, jadi range wajib diisi`,
        });
      }
      if (seen.has(sender.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["senders", i, "id"],
          message: `id "${sender.id}" dobel`,
        });
      }
      seen.add(sender.id);
      if (sender.unread90d > sender.count90d) {
        ctx.addIssue({
          code: "custom",
          path: ["senders", i, "unread90d"],
          message: "unread90d lebih besar dari count90d",
        });
      }
      if (sender.countAll !== null && sender.countAll < sender.count90d) {
        ctx.addIssue({
          code: "custom",
          path: ["senders", i, "countAll"],
          message: "countAll lebih kecil dari count90d",
        });
      }
    });
  });
export type Scan = z.infer<typeof scanSchema>;

export const decisionsSchema = z.strictObject({
  scanId: z.string().min(1),
  savedAt: timestamp,
  senders: z.record(z.string(), z.enum(CHOICES)),
  /** id pengirim yang emailnya dipindah ke Trash. Cuma user yang boleh mengisi. */
  trash: z.array(z.string()),
  archiveOld: z.boolean(),
  applyLabels: z.boolean(),
  markRead: z.boolean(),
});
export type Decisions = z.infer<typeof decisionsSchema>;

/** Catatan waktu user menghapus sendiri di Gmail. Claude nggak memakainya. */
export const progressSchema = z.strictObject({
  scanId: z.string().min(1),
  /** Cuma centangan yang diubah user. Bawaannya ada di isPicked. */
  picked: z.record(z.string(), z.boolean()),
  /** Pengirim yang kata user emailnya sudah dihapus. */
  done: z.record(z.string(), z.boolean()),
});
export type Progress = z.infer<typeof progressSchema>;

export const progressPatchSchema = z.strictObject({
  field: z.enum(["picked", "done"]),
  ids: z.array(z.string()).min(1),
  value: z.boolean(),
});
export type ProgressPatch = z.infer<typeof progressPatchSchema>;

export const reportSchema = z.strictObject({
  scanId: z.string().min(1),
  startedAt: timestamp,
  /** null selama masih jalan. */
  finishedAt: timestamp.nullable(),
  archived: count,
  labeled: count,
  markedRead: count,
  /** Thread yang dipindah ke Trash. */
  trashed: count,
  /** Label yang ditempel ke semua thread yang diarsip, buat membatalkan. */
  undoLabel: z.string().nullable(),
  senders: z.array(
    z.strictObject({
      id: z.string().min(1),
      action: z.enum(["unsub", "spam", "trash"]),
      result: z.enum(["done", "skipped", "failed"]),
      note: z.string(),
    }),
  ),
  notes: z.array(z.string()),
});
export type Report = z.infer<typeof reportSchema>;

/** Aturan yang butuh scan dan keputusan sekaligus. Kosong berarti cocok. */
export function decisionProblems(scan: Scan, decisions: Decisions): string[] {
  if (decisions.scanId !== scan.scanId) {
    return [
      `Keputusan ini untuk scan "${decisions.scanId}", bukan "${scan.scanId}".`,
    ];
  }
  const problems: string[] = [];
  const known = new Set(scan.senders.map((s) => s.id));
  const trash = new Set(decisions.trash);
  for (const id of new Set([...Object.keys(decisions.senders), ...trash])) {
    if (!known.has(id)) problems.push(`Pengirim "${id}" nggak ada di scan.`);
  }
  for (const sender of scan.senders) {
    const choice = decisions.senders[sender.id];
    if (!choice) {
      problems.push(`Belum ada keputusan untuk "${sender.id}".`);
    } else if (choice === "unsub" && sender.recommendation === "spam") {
      problems.push(
        `"${sender.id}" mencurigakan, jadi link unsubscribe-nya nggak boleh diklik.`,
      );
    }
    if (choice === "spam" && trash.has(sender.id)) {
      problems.push(
        `"${sender.id}" sudah ditandai spam, jadi nggak perlu dihapus juga.`,
      );
    }
  }
  return problems;
}

export function reportProblems(
  scan: Scan,
  decisions: Decisions | null,
  report: Report,
): string[] {
  if (report.scanId !== scan.scanId) {
    return [`Laporan ini untuk scan "${report.scanId}", bukan "${scan.scanId}".`];
  }
  if (!decisions) return ["Ada laporan, tapi decisions.json belum ada."];
  const trash = new Set(decisions.trash);
  return report.senders
    .filter((item) =>
      item.action === "trash"
        ? !trash.has(item.id)
        : decisions.senders[item.id] !== item.action,
    )
    .map((item) =>
      item.action === "trash"
        ? `Email dari "${item.id}" dilaporkan dihapus, padahal nggak dicentang.`
        : `"${item.id}" dilaporkan ${item.action}, padahal keputusannya ${decisions.senders[item.id] ?? "kosong"}.`,
    );
}

export type Parsed<T> =
  | { ok: true; value: T }
  | { ok: false; problems: string[] };

export function parseJson<T>(raw: string, schema: z.ZodType<T>): Parsed<T> {
  let json: unknown;
  try {
    // PowerShell suka menambahkan BOM di awal file.
    json = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch (error) {
    return { ok: false, problems: [`JSON rusak: ${(error as Error).message}`] };
  }
  const result = schema.safeParse(json);
  if (result.success) return { ok: true, value: result.data };
  return {
    ok: false,
    problems: result.error.issues.map(
      (issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`,
    ),
  };
}
