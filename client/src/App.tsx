import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();
type State = ApiResponse<typeof api, "getState">["state"];

const CHECK_ITEMS: { key: "A" | "B" | "C" | "D"; field: "checkA" | "checkB" | "checkC" | "checkD"; label: string; desc: string }[] = [
  { key: "A", field: "checkA", label: "項目A — 準備する", desc: "サンプルの最初のチェック項目" },
  { key: "B", field: "checkB", label: "項目B — 確認する", desc: "内容を見直したときにチェック" },
  { key: "C", field: "checkC", label: "項目C — 共有する", desc: "関係者に共有したときにチェック" },
  { key: "D", field: "checkD", label: "項目D — 完了にする", desc: "最後の仕上げが終わったらチェック" },
];

function DbBadge({ text }: { text: string }) {
  return (
    <span className="inline-block rounded bg-black/5 px-1.5 py-0.5 font-mono text-[11px] leading-4 text-[var(--dim)] dark:bg-white/10">
      DB: {text}
    </span>
  );
}

function sliderColor(v: number): string {
  if (v < 34) return "#0f766e";
  if (v < 67) return "#d97706";
  return "#e11d48";
}

export function App() {
  const queryClient = useQueryClient();

  // ローカル文脈でのみ先頭ブロックを出す（偽サーバー / ローカルファイル）
  const isLocalContext = useMemo(() => {
    if (typeof window === "undefined") return false;
    const h = window.location.hostname;
    return h === "localhost" || h === "127.0.0.1" || window.location.protocol === "file:";
  }, []);

  const stateQuery = useQuery({
    queryKey: ["state"],
    queryFn: () => api.getState({}),
  });
  const state: State | undefined = stateQuery.data?.state;

  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [memoDraft, setMemoDraft] = useState<string | null>(null);
  const [sliderDraft, setSliderDraft] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const titleValue = titleDraft ?? state?.titleText ?? "";
  const memoValue = memoDraft ?? state?.memoText ?? "";
  const sliderValue = sliderDraft ?? state?.sliderValue ?? 0;

  const applyState = (res: { state: State }) => {
    queryClient.setQueryData(["state"], res);
  };

  const updateMutation = useMutation({
    mutationFn: async (patch: Parameters<typeof api.updateState>[0]) => await api.updateState(patch),
    onSuccess: applyState,
    onError: (e) => setNotice(`保存に失敗しました: ${e instanceof Error ? e.message : String(e)}`),
  });

  const resetMutation = useMutation({
    mutationFn: async () => await api.resetState({}),
    onSuccess: (res) => {
      applyState(res);
      setTitleDraft(null);
      setMemoDraft(null);
      setSliderDraft(null);
      setNotice("状態を初期化しました。DBの値もリセットされています。");
    },
    onError: (e) => setNotice(`初期化に失敗しました: ${e instanceof Error ? e.message : String(e)}`),
  });

  // テキストのデバウンス保存
  useEffect(() => {
    if (!state) return;
    if (titleDraft === null && memoDraft === null) return;
    if (titleDraft === state.titleText && memoDraft === state.memoText) return;
    const t = setTimeout(() => {
      updateMutation.mutate({
        ...(titleDraft !== null ? { titleText: titleDraft } : {}),
        ...(memoDraft !== null ? { memoText: memoDraft } : {}),
      });
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titleDraft, memoDraft, state?.titleText, state?.memoText]);

  // 保存がサーバー値に追いついたらドラフトを手放す
  useEffect(() => {
    if (state && titleDraft !== null && titleDraft === state.titleText) setTitleDraft(null);
  }, [state, titleDraft]);
  useEffect(() => {
    if (state && memoDraft !== null && memoDraft === state.memoText) setMemoDraft(null);
  }, [state, memoDraft]);
  useEffect(() => {
    if (state && sliderDraft !== null && sliderDraft === state.sliderValue) setSliderDraft(null);
  }, [state, sliderDraft]);

  // スライダーのデバウンス保存
  useEffect(() => {
    if (!state || sliderDraft === null || sliderDraft === state.sliderValue) return;
    const t = setTimeout(() => updateMutation.mutate({ sliderValue: sliderDraft }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sliderDraft, state?.sliderValue]);

  const checkedCount = state ? [state.checkA, state.checkB, state.checkC, state.checkD].filter(Boolean).length : 0;
  const progressPct = (checkedCount / 4) * 100;
  const isComplete = !!state && checkedCount === 4 && state.toggleNotify;

  if (stateQuery.isPending) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <main className="px-4 py-16 text-center">
          <p className="text-sm text-[var(--dim)]">DBから状態を読み込み中…</p>
        </main>
      </div>
    );
  }

  if (stateQuery.error || !state) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <main className="px-4 py-16 text-center">
          <p className="text-base font-medium text-[var(--text)]">状態を読み込めませんでした</p>
          <p className="mt-2 text-sm text-[var(--dim)]">{stateQuery.error ? String(stateQuery.error) : ""}</p>
          <button
            type="button"
            onClick={() => stateQuery.refetch()}
            className="mt-6 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-white"
          >
            再読み込み
          </button>
        </main>
      </div>
    );
  }

  const barColor = sliderColor(sliderValue);
  const barHeight = 6 + Math.round((sliderValue / 100) * 18);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4">

        {/* ローカル文脈でのみ表示: Safariで開くブロック */}
        {isLocalContext && (
          <section aria-label="ローカル版への案内" className="mb-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <p className="text-sm font-medium">ローカル版で開いています</p>
            <a
              href="http://localhost:8765/"
              target="_blank"
              rel="noreferrer"
              className="mt-3 flex min-h-[44px] items-center justify-center rounded-full bg-[var(--accent)] px-5 text-base font-semibold text-white"
            >
              Safariで開く
            </a>
            <p className="mt-2 text-xs leading-5 text-[var(--dim)]">
              iPhoneで偽サーバー（ポート8765）を起動しているとき用。通常のMuse上では動作しません。
            </p>
          </section>
        )}

        <p className="text-sm leading-6 text-[var(--dim)]">
          すべての部品の状態はサーバー側のDBに保存されます。値を変えてページを再読み込みすると、保存された状態で復元されます。各部品の横の小さな表示が、DBに入っている値そのものです。
        </p>

        {/* 進捗ダッシュボード */}
        <section aria-label="進捗" className={`mt-5 rounded-2xl p-5 ${isComplete ? "bg-[#e11d48] text-white" : "bg-[var(--surface)] border border-[var(--border)]"}`}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className={`text-xs font-medium ${isComplete ? "text-white/80" : "text-[var(--dim)]"}`}>チェックの進捗</p>
              <p className="mt-1 text-3xl font-bold tabular-nums">{checkedCount}/4 完了</p>
            </div>
            <p className={`text-sm tabular-nums ${isComplete ? "text-white/90" : "text-[var(--dim)]"}`}>{progressPct}%</p>
          </div>
          <div className={`mt-4 h-3 w-full overflow-hidden rounded-full ${isComplete ? "bg-white/30" : "bg-black/10 dark:bg-white/10"}`} role="progressbar" aria-valuenow={checkedCount} aria-valuemin={0} aria-valuemax={4} aria-label="チェック完了数">
            <div
              className={`h-full rounded-full transition-all duration-300 ${isComplete ? "bg-white" : "bg-[var(--accent)]"}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {isComplete ? (
            <p className="mt-4 text-base font-semibold">🎉 完了条件を満たしました — 全チェックON＋通知ON の状態がDBに保存されています</p>
          ) : (
            <p className={`mt-3 text-xs leading-5 ${isComplete ? "" : "text-[var(--dim)]"}`}>
              完了条件: 4つのチェックをすべてON ＋ 「通知」トグルをON にすると、この表示が変わります。
            </p>
          )}
          <p className={`mt-2 font-mono text-[11px] ${isComplete ? "text-white/80" : "text-[var(--dim)]"}`}>
            updatedAt={state.updatedAt}
          </p>
        </section>

        {/* チェックボックス */}
        <section aria-label="チェックボックス" className="mt-6">
          <h2 className="text-lg font-semibold">1. チェックボックス</h2>
          <p className="mt-1 text-xs text-[var(--dim)]">ON/OFFが即座にDBへ保存されます</p>
          <div className="mt-3 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
            {CHECK_ITEMS.map((item, i) => {
              const checked = state[item.field];
              return (
                <label
                  key={item.key}
                  htmlFor={`check-${item.key}`}
                  className={`flex min-h-[56px] cursor-pointer items-center gap-3 px-4 py-3 ${i > 0 ? "border-t border-[var(--border)]" : ""}`}
                >
                  <input
                    id={`check-${item.key}`}
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => updateMutation.mutate({ [item.field]: e.target.checked } as Parameters<typeof api.updateState>[0])}
                    className="h-6 w-6 shrink-0 accent-[#0f766e]"
                    aria-label={item.label}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-medium">{item.label}</span>
                    <span className="block text-xs text-[var(--dim)]">{item.desc}</span>
                  </span>
                  <DbBadge text={`${item.field}=${checked}`} />
                </label>
              );
            })}
          </div>
        </section>

        {/* トグルスイッチ */}
        <section aria-label="トグルスイッチ" className="mt-8">
          <h2 className="text-lg font-semibold">2. スライドボタン（トグル）</h2>
          <p className="mt-1 text-xs text-[var(--dim)]">スイッチの状態もDBに保存されます</p>
          <div className="mt-3 space-y-3">
            <div className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-base font-medium">通知</span>
                <span className="block text-xs text-[var(--dim)]">{state.toggleNotify ? "通知はONです" : "通知はOFFです"}</span>
              </span>
              <DbBadge text={`toggleNotify=${state.toggleNotify}`} />
              <button
                type="button"
                role="switch"
                aria-checked={state.toggleNotify}
                aria-label="通知トグル"
                onClick={() => updateMutation.mutate({ toggleNotify: !state.toggleNotify })}
                className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${state.toggleNotify ? "bg-[var(--accent)]" : "bg-black/20 dark:bg-white/20"}`}
              >
                <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${state.toggleNotify ? "left-7" : "left-1"}`} />
              </button>
            </div>

            <div className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-base font-medium">追加セクションを表示</span>
                <span className="block text-xs text-[var(--dim)]">ONにすると下に詳細セクションが現れます</span>
              </span>
              <DbBadge text={`toggleExtra=${state.toggleExtra}`} />
              <button
                type="button"
                role="switch"
                aria-checked={state.toggleExtra}
                aria-label="追加セクション表示トグル"
                onClick={() => updateMutation.mutate({ toggleExtra: !state.toggleExtra })}
                className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${state.toggleExtra ? "bg-[var(--accent)]" : "bg-black/20 dark:bg-white/20"}`}
              >
                <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${state.toggleExtra ? "left-7" : "left-1"}`} />
              </button>
            </div>
          </div>

          {state.toggleExtra && (
            <div className="mt-3 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--surface)] p-4" aria-label="追加セクション">
              <p className="text-base font-semibold">追加セクション（トグルONで表示）</p>
              <p className="mt-2 text-sm leading-6 text-[var(--dim)]">
                この領域は toggleExtra=true のときだけ表示されます。OFFにすると隠れ、その状態もDBに残ります。再読み込みしても、ONなら表示されたまま復元されます。
              </p>
              <ul className="mt-3 space-y-1 text-sm">
                <li>現在のスライダー値: <strong className="tabular-nums">{sliderValue}</strong></li>
                <li>チェック済み: <strong className="tabular-nums">{checkedCount}/4</strong></li>
                <li>タイトル文字数: <strong className="tabular-nums">{titleValue.length}文字</strong></li>
                <li>メモ文字数: <strong className="tabular-nums">{memoValue.length}文字</strong></li>
              </ul>
            </div>
          )}
        </section>

        {/* スライダー */}
        <section aria-label="レンジスライダー" className="mt-8">
          <h2 className="text-lg font-semibold">3. レンジスライダー（0〜100）</h2>
          <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex items-end justify-between">
              <p className="text-4xl font-bold tabular-nums" style={{ color: barColor }}>{sliderValue}</p>
              <DbBadge text={`sliderValue=${sliderValue}`} />
            </div>
            <div
              className="mt-4 w-full rounded-full transition-all duration-150"
              style={{ height: `${barHeight}px`, backgroundColor: barColor }}
              aria-hidden="true"
            />
            <p className="mt-2 text-xs text-[var(--dim)]">値でバーの色と太さが変わります（〜33: ティール / 〜66: アンバー / 67〜: ローズ）</p>
            <input
              {...FIELDS.updateState.sliderValue}
              type="range"
              min={0}
              max={100}
              step={1}
              value={sliderValue}
              onChange={(e) => setSliderDraft(Number(e.target.value))}
              onPointerUp={() => { if (sliderDraft !== null) updateMutation.mutate({ sliderValue: sliderDraft }); }}
              onBlur={() => { if (sliderDraft !== null) updateMutation.mutate({ sliderValue: sliderDraft }); }}
              aria-label="スライダー値 0から100"
              className="mt-4 w-full accent-[#0f766e]"
              style={{ minHeight: 44 }}
            />
            <div className="flex justify-between text-xs tabular-nums text-[var(--dim)]"><span>0</span><span>50</span><span>100</span></div>
          </div>
        </section>

        {/* テキスト入力 */}
        <section aria-label="テキスト入力" className="mt-8">
          <h2 className="text-lg font-semibold">4. テキスト入力</h2>
          <p className="mt-1 text-xs text-[var(--dim)]">入力は少し待つと自動でDBに保存され、下のプレビューに即時反映されます</p>
          <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <label htmlFor="title-input" className="text-sm font-medium">タイトル（1行）</label>
            <input
              {...FIELDS.updateState.titleText}
              id="title-input"
              type="text"
              value={titleValue}
              onChange={(e) => setTitleDraft(e.target.value)}
              placeholder="例: 今日の買い物リスト"
              aria-label="タイトル 1行入力"
              className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)]"
            />
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-xs tabular-nums text-[var(--dim)]">{titleValue.length}文字</span>
              <DbBadge text={`titleText="${state.titleText}"`} />
            </div>

            <label htmlFor="memo-input" className="mt-5 block text-sm font-medium">メモ（複数行）</label>
            <textarea
              {...FIELDS.updateState.memoText}
              id="memo-input"
              value={memoValue}
              onChange={(e) => setMemoDraft(e.target.value)}
              placeholder="自由にメモを書いてください。再読み込みしても残ります。"
              aria-label="メモ 複数行入力"
              rows={4}
              className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-base leading-6 outline-none focus:border-[var(--accent)]"
            />
            <div className="mt-1.5 flex items-center justify-between">
              <span className="text-xs tabular-nums text-[var(--dim)]">{memoValue.length}文字</span>
              <DbBadge text={`memoText=${state.memoText.length}文字保存済み`} />
            </div>
          </div>

          <div className="mt-3 rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4" aria-label="プレビュー">
            <p className="text-xs font-medium text-[var(--dim)]">プレビュー（入力が即時反映）</p>
            <p className="mt-2 text-xl font-semibold break-words">{titleValue || <span className="text-[var(--dim)]">（タイトル未入力）</span>}</p>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{memoValue || <span className="text-[var(--dim)]">（メモ未入力）</span>}</p>
          </div>
        </section>

        {/* DB状態一覧とリセット */}
        <section aria-label="DBに保存されている全状態" className="mt-8">
          <h2 className="text-lg font-semibold">DBに保存されている全状態</h2>
          <p className="mt-1 text-xs leading-5 text-[var(--dim)]">Museからは getState アクションでこの内容をそのまま読み取れます。</p>
          <pre className="mt-3 overflow-x-auto rounded-2xl bg-[#111827] p-4 font-mono text-xs leading-6 text-[#a7f3d0]">
{JSON.stringify({
  checkA: state.checkA, checkB: state.checkB, checkC: state.checkC, checkD: state.checkD,
  toggleNotify: state.toggleNotify, toggleExtra: state.toggleExtra,
  sliderValue: state.sliderValue, titleText: state.titleText, memoText: state.memoText,
}, null, 2)}
          </pre>
          {notice && <p role="status" className="mt-3 text-sm text-[var(--accent)]">{notice}</p>}
          {updateMutation.isPending && <p className="mt-2 text-xs text-[var(--dim)]">保存中…</p>}
          <button
            type="button"
            onClick={() => resetMutation.mutate()}
            disabled={resetMutation.isPending}
            aria-label="状態を初期化する"
            className="mt-4 min-h-[44px] w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 text-base font-medium disabled:opacity-50"
          >
            状態を初期化（resetState）
          </button>
          <p className="mt-2 text-center text-xs text-[var(--dim)]">すべての値を初期値に戻し、DBにも反映します</p>
        </section>
      </main>
    </div>
  );
}
