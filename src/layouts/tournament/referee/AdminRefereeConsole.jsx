/* eslint-disable react/prop-types */
import React, { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";

import {
  Alert,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
  Skeleton,
} from "dreamspos/ui";
import {
  Empty,
  Fold,
  MATCH_STATUS,
  MoreMenu,
  PageTop,
  Pick,
  Section,
  Segments,
  StatusTag,
  SwitchRow,
  Tag,
  confirmDialog,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import {
  useGetMatchQuery,
  useRefereeIncPointMutation,
  useRefereeNextGameMutation,
  useRefereeSetGameScoreMutation,
  useRefereeSetStatusMutation,
  useRefereeSetWinnerMutation,
} from "slices/tournamentsApiSlice";
import { useSocket } from "context/SocketContext";
import RefereeMatchesPanel from "./RefereeMatchesPanel";
import {
  bracketText,
  courtName,
  errorText,
  eventTypeOf,
  matchCode,
  poolText,
  roundText,
  teamName,
} from "./matchInfo";
import "./referee.css";

/* ===== Luật tính điểm ===== */
const needWins = (bestOf = 3) => Math.floor(bestOf / 2) + 1;
const isGameWin = (a = 0, b = 0, pointsToWin = 11, winByTwo = true) => {
  const max = Math.max(a, b);
  const min = Math.min(a, b);
  if (max < pointsToWin) return false;
  const diff = max - min;
  return winByTwo ? diff >= 2 : diff >= 1;
};

function computeEarlyFinalizeScore(curA, curB, { pointsToWin = 11, winByTwo = true }, winner) {
  const needGap = winByTwo ? 2 : 1;
  if (winner === "A") {
    const base = Math.max(pointsToWin, curA, curB + needGap);
    const finalA = base;
    const finalB = Math.min(curB, finalA - needGap);
    return { a: finalA, b: finalB };
  } else {
    const base = Math.max(pointsToWin, curB, curA + needGap);
    const finalB = base;
    const finalA = Math.min(curA, finalB - needGap);
    return { a: finalA, b: finalB };
  }
}

// Đang gõ chữ hoặc đang mở hộp thoại, menu thì phím tắt không được chạm vào điểm
const isEditableTarget = (el) => {
  if (!el) return false;
  const tag = el.tagName?.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (el.isContentEditable) return true;
  return Boolean(
    el.closest?.(
      '.MuiInputBase-root, [role="combobox"], [contenteditable="true"], [data-hotkeys-ignore="true"]'
    )
  );
};
const overlayOpen = () => Boolean(document.querySelector('[role="dialog"], [role="menu"]'));

const rulesText = (rules) => {
  const mode = String(rules?.cap?.mode || "none");
  const points = Number(rules?.cap?.points);
  const cap =
    points && mode !== "none"
      ? `chạm ${points} điểm là ${mode === "hard" ? "kết thúc ván" : "bỏ luật cách 2 điểm"}`
      : "";
  return [
    `Thắng ${needWins(rules.bestOf)} trên ${rules.bestOf} ván`,
    `ván tới ${rules.pointsToWin} điểm`,
    rules.winByTwo ? "phải hơn 2 điểm" : "chỉ cần hơn 1 điểm",
    cap,
  ]
    .filter(Boolean)
    .join(", ");
};

/* ===== Bốc thăm màu ===== */
function ColorCoinToss() {
  const [phase, setPhase] = React.useState("idle");
  const [active, setActive] = React.useState("blue");
  const [result, setResult] = React.useState(null);
  const flipTimeoutRef = React.useRef(null);
  const stopTimeoutRef = React.useRef(null);
  const startAtRef = React.useRef(0);
  const activeRef = React.useRef(active);
  React.useEffect(() => {
    activeRef.current = active;
  }, [active]);
  const clearTimers = React.useCallback(() => {
    if (flipTimeoutRef.current) {
      clearTimeout(flipTimeoutRef.current);
      flipTimeoutRef.current = null;
    }
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
  }, []);
  React.useEffect(() => () => clearTimers(), [clearTimers]);
  const tickFlip = React.useCallback(() => {
    const now =
      typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
    const elapsed = now - startAtRef.current;
    const total = 5000;
    const progress = Math.min(1, elapsed / total);
    const base = 90;
    const slowFactor = 700;
    const delay = Math.round(base + slowFactor * progress);
    setActive((p) => (p === "blue" ? "red" : "blue"));
    flipTimeoutRef.current = setTimeout(tickFlip, delay);
  }, []);
  const start = React.useCallback(() => {
    if (phase === "running") return;
    clearTimers();
    setResult(null);
    setPhase("running");
    setActive(Math.random() < 0.5 ? "blue" : "red");
    startAtRef.current =
      typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
    tickFlip();
    stopTimeoutRef.current = setTimeout(() => {
      if (flipTimeoutRef.current) {
        clearTimeout(flipTimeoutRef.current);
        flipTimeoutRef.current = null;
      }
      const finalColor = activeRef.current;
      setPhase("done");
      setResult(finalColor);
      setActive(finalColor);
    }, 5000);
  }, [phase, clearTimers, tickFlip]);
  const reset = React.useCallback(() => {
    clearTimers();
    setPhase("idle");
    setActive("blue");
    setResult(null);
  }, [clearTimers]);
  const name = (kind) => (kind === "blue" ? "Đội Xanh" : "Đội Đỏ");
  return (
    <>
      <div className="rf-toss">
        {["blue", "red"].map((kind) => (
          <div
            key={kind}
            data-tone={kind === "blue" ? "info" : "bad"}
            data-on={(phase !== "idle" && active === kind) || undefined}
          >
            {name(kind)}
          </div>
        ))}
      </div>
      <div className="rf-line">
        <div role="status">
          {phase === "idle" ? "Chạy 5 giây rồi dừng ngẫu nhiên ở một đội." : null}
          {phase === "running" ? "Đang bốc thăm…" : null}
          {phase === "done" && result ? <strong>Kết quả: {name(result)}</strong> : null}
        </div>
        <div className="kit-row">
          {phase === "done" ? (
            <Button variant="outlined" color="inherit" onClick={reset}>
              Xoá kết quả
            </Button>
          ) : null}
          <Button variant="outlined" onClick={start} disabled={phase === "running"}>
            Bốc thăm
          </Button>
        </div>
      </div>
    </>
  );
}

/* ===== Một bên bảng điểm: tên, ai giao, điểm, nút cộng, nút bỏ điểm ===== */
function TeamPanel({ side, name, score, serving, flash, canAdd, canTake, onAdd, onTake }) {
  return (
    <div
      className="rf-team"
      data-serve={Boolean(serving) || undefined}
      data-flash={flash || undefined}
    >
      <span className="kit-sub">Đội {side}</span>
      <h6>{name}</h6>
      <div className="rf-serve">{serving ? <Tag tone="warn">{serving}</Tag> : null}</div>
      <div className="rf-score" aria-live="polite" aria-label={`Điểm đội ${side}: ${score}`}>
        {score}
      </div>
      <button
        type="button"
        className="rf-plus"
        disabled={!canAdd}
        onClick={onAdd}
        aria-label={`Cộng 1 điểm cho đội ${side}`}
      >
        +1 điểm
      </button>
      <button
        type="button"
        className="rf-minus"
        disabled={!canTake}
        onClick={onTake}
        aria-label={`Bỏ 1 điểm của đội ${side}`}
      >
        Bỏ 1 điểm
      </button>
    </div>
  );
}

export default function AdminRefereeConsole() {
  // Hai trang danh sách mở bàn chấm kèm sẵn mã trận trên đường dẫn
  const { matchId: pathId } = useParams();
  const [search] = useSearchParams();
  const urlId = pathId || search.get("matchId") || null;
  const [selectedId, setSelectedId] = useState(urlId);
  useEffect(() => {
    if (urlId) setSelectedId(urlId);
  }, [urlId]);

  // currentData: khi đổi trận thì bỏ ngay dữ liệu trận cũ, tránh chấm nhầm trận
  const {
    currentData: match,
    isFetching: detailFetching,
    error: detailErr,
    refetch: refetchDetail,
  } = useGetMatchQuery(selectedId, { skip: !selectedId });

  const [incPoint] = useRefereeIncPointMutation();
  const [setGame] = useRefereeSetGameScoreMutation();
  const [setStatus] = useRefereeSetStatusMutation();
  const [setWinner] = useRefereeSetWinnerMutation();
  const [nextGame] = useRefereeNextGameMutation();

  const socket = useSocket();
  // Báo ở cạnh dưới để không che bảng điểm
  const showSnack = (type, msg) => toast[type](msg, { position: "bottom-center", autoClose: 2500 });

  const [autoNextGame, setAutoNextGame] = useState(false);
  const [earlyOpen, setEarlyOpen] = useState(false);
  const [earlyWinner, setEarlyWinner] = useState("A");
  const [useCurrentScore, setUseCurrentScore] = useState(false);
  const [scoreActionBusy, setScoreActionBusy] = useState(false);
  const scoreActionBusyRef = useRef(false);

  // Vào phòng của trận để nhận cập nhật trực tiếp
  useEffect(() => {
    if (!socket || !selectedId) return undefined;
    socket.emit("match:join", { matchId: selectedId });
    const onPatched = (payload) => {
      const id = payload?.matchId || payload?.data?._id || payload?._id;
      if (id === selectedId) refetchDetail();
    };
    const events = [
      "status:updated",
      "winner:updated",
      "match:patched",
      "match:update",
      "match:snapshot",
    ];
    events.forEach((e) => socket.on(e, onPatched));
    return () => {
      socket.emit("match:leave", { matchId: selectedId });
      events.forEach((e) => socket.off(e, onPatched));
    };
  }, [socket, selectedId, refetchDetail]);

  const rules = match?.rules || { bestOf: 3, pointsToWin: 11, winByTwo: true };
  const isDoubles = eventTypeOf(match) !== "single";
  const gs = match?.gameScores || [];
  const needSetWinsVal = needWins(rules.bestOf);
  const currentIndex = Math.max(0, gs.length - 1);
  const curA = gs[currentIndex]?.a ?? 0;
  const curB = gs[currentIndex]?.b ?? 0;
  const serve = match?.serve || { side: "A", server: 2 };
  const serveSide = serve.side || "A";
  const serveNo = serve.server || 2;
  const callout = serve.side === "A" ? `${curA}-${curB}-${serveNo}` : `${curB}-${curA}-${serveNo}`;

  const gameDone = isGameWin(curA, curB, rules.pointsToWin, rules.winByTwo);
  const aWins = gs.filter(
    (g) => isGameWin(g?.a, g?.b, rules.pointsToWin, rules.winByTwo) && g.a > g.b
  ).length;
  const bWins = gs.filter(
    (g) => isGameWin(g?.a, g?.b, rules.pointsToWin, rules.winByTwo) && g.b > g.a
  ).length;
  const matchPointReached = aWins === needSetWinsVal || bWins === needSetWinsVal;

  /* ===== Nháy sáng bên vừa có điểm ===== */
  const [flashA, setFlashA] = useState(false);
  const [flashB, setFlashB] = useState(false);
  const prevRef = useRef({ matchId: null, gi: 0, a: 0, b: 0 });
  useEffect(() => {
    if (!match) return;
    const prev = prevRef.current;
    if (prev.matchId === match._id && prev.gi === currentIndex) {
      if (curA > prev.a) {
        setFlashA(true);
        setTimeout(() => setFlashA(false), 750);
      }
      if (curB > prev.b) {
        setFlashB(true);
        setTimeout(() => setFlashB(false), 750);
      }
    }
    prevRef.current = { matchId: match._id, gi: currentIndex, a: curA, b: curB };
  }, [match?._id, currentIndex, curA, curB]);

  /* ===== actions ===== */
  const onStart = async () => {
    if (!match) return;
    try {
      await setStatus({ matchId: match._id, status: "live" }).unwrap();
      socket?.emit("status:update", { matchId: match._id, status: "live" });
      socket?.emit("match:started", { matchId: match._id });
      if (gs.length === 0) {
        await setGame({
          matchId: match._id,
          gameIndex: 0,
          a: 0,
          b: 0,
          autoNext: autoNextGame,
        }).unwrap();
      }
    } catch (e) {
      showSnack("error", e?.data?.message || e?.error || "Chưa bắt đầu được trận");
    }
  };

  const onFinish = async () => {
    if (!match) return;
    let w = match.winner || "";
    if (aWins !== bWins) w = aWins > bWins ? "A" : "B";
    try {
      if (w) await setWinner({ matchId: match._id, winner: w }).unwrap();
      await setStatus({ matchId: match._id, status: "finished" }).unwrap();
      socket?.emit("status:update", { matchId: match._id, status: "finished", winner: w });
    } catch (e) {
      showSnack("error", e?.data?.message || e?.error || "Chưa kết thúc được trận");
    }
  };

  const onPickWinner = async (w) => {
    if (!match) return;
    try {
      await setWinner({ matchId: match._id, winner: w }).unwrap();
      socket?.emit("winner:update", { matchId: match._id, winner: w });
    } catch (e) {
      showSnack("error", e?.data?.message || e?.error || "Chưa lưu được đội thắng");
    }
  };

  const inc = async (side) => {
    if (!match || match.status !== "live") return;
    if (scoreActionBusyRef.current) return;

    scoreActionBusyRef.current = true;
    setScoreActionBusy(true);
    try {
      await incPoint({ matchId: match._id, side, delta: +1, autoNext: autoNextGame }).unwrap();
      await refetchDetail();
      if (side === "A") {
        setFlashA(true);
        setTimeout(() => setFlashA(false), 750);
      } else {
        setFlashB(true);
        setTimeout(() => setFlashB(false), 750);
      }
    } catch (e) {
      showSnack("error", e?.data?.message || e?.error || "Chưa cộng được điểm");
    } finally {
      scoreActionBusyRef.current = false;
      setScoreActionBusy(false);
    }
  };

  const dec = async (side) => {
    if (!match || match.status === "finished") return;
    if (scoreActionBusyRef.current) return;

    scoreActionBusyRef.current = true;
    setScoreActionBusy(true);
    try {
      await incPoint({ matchId: match._id, side, delta: -1, autoNext: autoNextGame }).unwrap();
      await refetchDetail();
    } catch (e) {
      showSnack("error", e?.data?.message || e?.error || "Chưa bỏ được điểm");
    } finally {
      scoreActionBusyRef.current = false;
      setScoreActionBusy(false);
    }
  };

  // 👉 DÙNG nextGame API để mở ván mới (BE sẽ chặn khi không tick hoặc khi đã đủ set)
  const startNextGame = async () => {
    if (!match) return;
    try {
      await nextGame({ matchId: match._id, autoNext: autoNextGame }).unwrap();
      await refetchDetail();
      socket?.emit("match:patched", { matchId: match._id, autoNext: autoNextGame });
    } catch (e) {
      showSnack("error", e?.data?.message || e?.error || "Chưa mở được ván mới");
    }
  };

  const onClickStartNext = () => {
    if (!match) return;
    if (autoNextGame) {
      // Auto mode: cứ gọi nextGame, BE quyết định
      startNextGame();
    } else {
      // Manual mode: nếu ván chưa đủ điều kiện, yêu cầu chốt sớm; nếu đủ thì gọi luôn
      if (isGameWin(curA, curB, rules.pointsToWin, rules.winByTwo)) {
        startNextGame();
      } else {
        setEarlyWinner("A");
        setUseCurrentScore(false);
        setEarlyOpen(true);
      }
    }
  };

  const confirmEarlyEnd = async () => {
    if (!match) return;

    try {
      // 1) Tính điểm chốt ván
      let aFinal, bFinal;

      if (useCurrentScore) {
        if (curA === curB) {
          showSnack(
            "error",
            "Hai đội đang hoà nên chưa ghi được đúng tỉ số này. Hãy chọn đội thắng."
          );
          return;
        }
        aFinal = curA;
        bFinal = curB;
      } else {
        const winner = curA === curB ? earlyWinner : curA > curB ? "A" : "B";
        const fin = computeEarlyFinalizeScore(curA, curB, rules, winner);
        aFinal = fin.a;
        bFinal = fin.b;
      }

      // 2) Chốt ván hiện tại (để BE biết autoNext hay không)
      const setRes = await setGame({
        matchId: match._id,
        gameIndex: currentIndex,
        a: aFinal,
        b: bFinal,
        autoNext: autoNextGame,
      }).unwrap();

      // 3) Tính lại số ván thắng từ response để biết trận đã đủ set chưa
      const scores = Array.isArray(setRes?.gameScores)
        ? setRes.gameScores
        : gs.map((g, i) => (i === currentIndex ? { a: aFinal, b: bFinal } : g));

      const aW = scores.filter(
        (g) => isGameWin(g?.a, g?.b, rules.pointsToWin, rules.winByTwo) && (g?.a ?? 0) > (g?.b ?? 0)
      ).length;
      const bW = scores.filter(
        (g) => isGameWin(g?.a, g?.b, rules.pointsToWin, rules.winByTwo) && (g?.b ?? 0) > (g?.a ?? 0)
      ).length;
      const need = needWins(rules.bestOf);
      const matchDoneNow = aW >= need || bW >= need;

      // 4) Hành vi theo autoNext
      if (autoNextGame) {
        // BE có quyền tự mở ván/hoặc tự kết thúc nếu đủ set
        // => chỉ thông báo gọn, BE đã xử lý.
        showSnack("success", `Đã chốt ván ${currentIndex + 1}`);
      } else {
        // MỌI THỨ THỦ CÔNG
        if (!matchDoneNow) {
          // Chưa đủ set → mở ván mới thủ công bằng nextGame
          try {
            await nextGame({ matchId: match._id, autoNext: false }).unwrap();
            showSnack("success", `Đã chốt ván ${currentIndex + 1} và mở ván mới`);
          } catch (e) {
            // BE có thể trả 409/400 tùy tình huống; ta chỉ coi như đã chốt xong
            showSnack("success", `Đã chốt ván ${currentIndex + 1}`);
          }
        } else {
          // Đủ set rồi → KHÔNG mở ván, KHÔNG kết thúc trận tự động
          showSnack(
            "info",
            `Đã chốt ván ${currentIndex + 1}. Trận đã đủ số ván thắng, hãy bấm Kết thúc trận.`
          );
        }
      }

      socket?.emit("match:patched", { matchId: match._id });
      setEarlyOpen(false);
    } catch (e) {
      showSnack("error", e?.data?.message || e?.error || "Chưa chốt được ván");
    }
  };

  const setServe = (side, server, msg) => {
    socket?.emit("serve:set", { matchId: match._id, side, server });
    showSnack("info", msg);
  };

  // Kết thúc khi chưa đội nào đủ ván thắng thì hỏi lại, tránh chạm nhầm phím cách
  const askFinish = async () => {
    if (!match) return;
    if (!matchPointReached) {
      let winnerLine = "Chưa có đội thắng, bạn sẽ phải tự chọn sau khi kết thúc.";
      if (aWins !== bWins) {
        winnerLine = `Đội thắng sẽ là ${teamName(match, aWins > bWins ? "A" : "B")}.`;
      } else if (match.winner) {
        winnerLine = `Đội thắng giữ nguyên là ${teamName(match, match.winner)}.`;
      }
      const ok = await confirmDialog({
        title: "Kết thúc trận khi chưa đủ ván?",
        text: `Chưa đội nào thắng đủ ${needSetWinsVal} ván. ${winnerLine}`,
        confirm: "Kết thúc trận",
        danger: true,
      });
      if (!ok) return;
    }
    await onFinish();
  };

  // Phím tắt
  useEffect(() => {
    const onKey = (e) => {
      if (isEditableTarget(e.target) || earlyOpen || overlayOpen()) return;
      if (!match) return;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (["a", "z", "k", "m", " "].includes(k)) e.preventDefault();
      if (k === "a") inc("A");
      if (k === "z") dec("A");
      if (k === "k") inc("B");
      if (k === "m") dec("B");
      if (k === " ") {
        if (match.status !== "live") onStart();
        else askFinish();
      }
    };
    window.addEventListener("keydown", onKey, { passive: false });
    return () => window.removeEventListener("keydown", onKey);
  }, [match, selectedId, earlyOpen, autoNextGame, socket]);

  const live = match?.status === "live";
  const finished = match?.status === "finished";
  const canAdd = !scoreActionBusy && live && !matchPointReached && !gameDone;
  const canTake = !scoreActionBusy && !finished;

  /* ===== Câu nhắc việc cần làm tiếp theo ===== */
  let next = null;
  if (match) {
    const startBtn = (
      <Button variant="contained" size="large" onClick={onStart}>
        Bắt đầu trận
      </Button>
    );
    const finishBtn = (
      <Button variant="contained" size="large" onClick={askFinish}>
        Kết thúc trận
      </Button>
    );
    if (finished) {
      next = {
        tone: "good",
        text: match.winner
          ? `Trận đã kết thúc. Đội thắng: ${teamName(match, match.winner)}.`
          : "Trận đã kết thúc nhưng chưa có đội thắng. Hãy chọn đội thắng bên dưới.",
      };
    } else if (!live) {
      next = {
        tone: "info",
        text: "Trận chưa bắt đầu. Bấm Bắt đầu trận để mở nút cộng điểm.",
        action: startBtn,
      };
    } else if (matchPointReached) {
      next = {
        tone: "good",
        text: `${teamName(match, aWins > bWins ? "A" : "B")} đã thắng đủ ${needSetWinsVal} ván.`,
        action: finishBtn,
      };
    } else if (gameDone) {
      next = {
        tone: "warn",
        text: `Ván ${currentIndex + 1} đã xong, ${teamName(
          match,
          curA > curB ? "A" : "B"
        )} thắng ván.`,
        action: (
          <Button variant="contained" size="large" onClick={onClickStartNext}>
            Bắt đầu ván tiếp theo
          </Button>
        ),
      };
    } else {
      next = { tone: undefined, text: `Đang đấu ván ${currentIndex + 1}.` };
    }
  }

  let desk;
  if (!selectedId) {
    desk = (
      <Section>
        <Empty
          icon="scoreboard"
          title="Chưa chọn trận"
          text="Chọn một trận trong danh sách để mở bảng điểm."
        />
      </Section>
    );
  } else if (detailErr && !match) {
    desk = (
      <Alert
        severity="error"
        action={
          <Button size="small" onClick={refetchDetail}>
            Tải lại
          </Button>
        }
      >
        Chưa mở được trận này. {errorText(detailErr, "")}
      </Alert>
    );
  } else if (!match) {
    desk = detailFetching ? (
      <Section>
        <div aria-busy="true">
          <Skeleton width="50%" height={28} />
          <Skeleton height={220} />
        </div>
      </Section>
    ) : (
      <Alert severity="warning">Không tìm thấy trận này. Có thể trận đã bị xoá.</Alert>
    );
  } else {
    const servingText = (side) => {
      if (serveSide !== side || !match.serve?.side) return "";
      return isDoubles ? `Đang giao, người ${serveNo}` : "Đang giao";
    };
    desk = (
      <div className="kit-stack">
        <Section>
          <div className="rf-line">
            <div>
              <div className="rf-tags">
                <span className="rf-code">{matchCode(match)}</span>
                <StatusTag map={MATCH_STATUS} value={match.status} />
                {courtName(match) ? <Tag tone="info">{courtName(match)}</Tag> : null}
                {match.status === "queued" && Number.isFinite(Number(match.queueOrder ?? NaN)) ? (
                  <Tag>Thứ {match.queueOrder} trong hàng chờ</Tag>
                ) : null}
              </div>
              <span className="rf-note">
                {[match.tournament?.name, bracketText(match), poolText(match), roundText(match)]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <span className="rf-note">{rulesText(rules)}</span>
            </div>
            <MoreMenu
              items={[
                {
                  label: finished ? "Mở lại trận để chấm tiếp" : "Bắt đầu trận",
                  icon: "play_arrow",
                  disabled: live,
                  onClick: onStart,
                },
                {
                  label: "Kết thúc trận",
                  icon: "stop",
                  disabled: finished,
                  onClick: askFinish,
                },
              ]}
            />
          </div>
          <div className="rf-busy" data-on={detailFetching || undefined} />
          <div className="rf-next" data-tone={next.tone} role="status">
            <p>{next.text}</p>
            {next.action}
          </div>

          <div className="rf-board">
            <TeamPanel
              side="A"
              name={teamName(match, "A")}
              score={curA}
              serving={servingText("A")}
              flash={flashA}
              canAdd={canAdd}
              canTake={canTake}
              onAdd={() => inc("A")}
              onTake={() => dec("A")}
            />
            <div className="rf-mid">
              <strong>Ván {currentIndex + 1}</strong>
              <span>Cần thắng {needSetWinsVal} ván</span>
              {isDoubles ? (
                <>
                  <strong className="rf-call">{callout}</strong>
                  <span>Đọc: đội giao, đội nhận, người giao</span>
                </>
              ) : null}
            </div>
            <TeamPanel
              side="B"
              name={teamName(match, "B")}
              score={curB}
              serving={servingText("B")}
              flash={flashB}
              canAdd={canAdd}
              canTake={canTake}
              onAdd={() => inc("B")}
              onTake={() => dec("B")}
            />
          </div>

          <ul className="rf-games" aria-label="Tỉ số từng ván">
            {Array.from({ length: Math.max(gs.length, rules.bestOf) }).map((_, i) => {
              const a = gs[i]?.a;
              const b = gs[i]?.b;
              const done = isGameWin(a, b, rules.pointsToWin, rules.winByTwo);
              const has = typeof a === "number" && typeof b === "number";
              return (
                // eslint-disable-next-line react/no-array-index-key
                <li key={i} data-now={(i === currentIndex && !finished) || undefined}>
                  Ván {i + 1}
                  {has ? (
                    <span>
                      <b data-win={(done && a > b) || undefined}>{a}</b>
                      {" - "}
                      <b data-win={(done && b > a) || undefined}>{b}</b>
                    </span>
                  ) : (
                    <span>chưa đấu</span>
                  )}
                </li>
              );
            })}
          </ul>
        </Section>

        <Section title="Điều khiển trận">
          {isDoubles ? (
            <div className="rf-line">
              <div>
                <strong>Giao bóng</strong>
                <span className="rf-note">Đặt lại khi bảng điểm lệch với thực tế trên sân.</span>
              </div>
              <div className="kit-row">
                <Segments
                  label="Đội giao bóng"
                  value={serveSide}
                  onChange={(side) => setServe(side, serveNo, `Đã đặt đội ${side} giao bóng`)}
                  options={[
                    { value: "A", label: "Đội A giao" },
                    { value: "B", label: "Đội B giao" },
                  ]}
                />
                <Segments
                  label="Người giao bóng"
                  value={serveNo}
                  onChange={(n) => setServe(serveSide, n, `Đã đặt người giao số ${n}`)}
                  options={[
                    { value: 1, label: "Người số 1" },
                    { value: 2, label: "Người số 2" },
                  ]}
                />
              </div>
            </div>
          ) : null}
          <div className="rf-line">
            <div>
              <strong>Ván tiếp theo</strong>
              <span className="rf-note">
                {gameDone || autoNextGame
                  ? "Mở ván mới khi ván này đã đủ điểm."
                  : "Ván này chưa đủ điểm: hệ thống sẽ hỏi cách chốt ván trước khi mở ván mới."}
              </span>
            </div>
            <Button variant="outlined" color="inherit" onClick={onClickStartNext} disabled={!live}>
              Bắt đầu ván tiếp theo
            </Button>
          </div>
          <div className="rf-line">
            <div>
              <strong>Đội thắng trận</strong>
              <span className="rf-note">
                {finished
                  ? "Đổi ở đây khi máy ghi sai đội thắng."
                  : "Chỉ chọn được sau khi trận kết thúc."}
              </span>
            </div>
            <Pick
              label="Đội thắng"
              value={match.winner || ""}
              disabled={!finished}
              onChange={onPickWinner}
              options={[
                { value: "", label: "Chưa chọn" },
                { value: "A", label: `A: ${teamName(match, "A")}` },
                { value: "B", label: `B: ${teamName(match, "B")}` },
              ]}
            />
          </div>
          <SwitchRow
            label="Tự sang ván mới"
            hint="Ván vừa đủ điểm là máy chủ mở ván tiếp theo, không cần bấm nút."
            checked={autoNextGame}
            onChange={setAutoNextGame}
          />
          {!finished ? (
            <Fold title="Bốc thăm chọn đội Xanh hoặc Đỏ">
              <ColorCoinToss />
            </Fold>
          ) : null}
          <Fold title="Phím tắt trên bàn phím">
            <ul className="rf-keys">
              <li>
                <kbd>A</kbd>Cộng điểm đội A
              </li>
              <li>
                <kbd>Z</kbd>Bỏ 1 điểm đội A
              </li>
              <li>
                <kbd>K</kbd>Cộng điểm đội B
              </li>
              <li>
                <kbd>M</kbd>Bỏ 1 điểm đội B
              </li>
              <li>
                <kbd>Phím cách</kbd>Bắt đầu hoặc kết thúc trận
              </li>
            </ul>
          </Fold>
        </Section>
      </div>
    );
  }

  const tied = curA === curB;
  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop desc="Chọn trận, bấm Bắt đầu trận rồi cộng điểm cho từng đội. Điểm lên ngay trên bảng điểm trực tiếp." />
      <div className="rf-desk" data-picked={Boolean(selectedId) || undefined}>
        <RefereeMatchesPanel selectedId={selectedId} onPickMatch={setSelectedId} />
        {desk}
      </div>
      <Footer />

      <Dialog open={earlyOpen} onClose={() => setEarlyOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Chốt ván {currentIndex + 1} khi chưa đủ điểm?</DialogTitle>
        <DialogContent>
          <p className="kit-ask-text">
            Tỉ số hiện tại:{" "}
            <b>
              {curA} - {curB}
            </b>
            . {tied ? "Hai đội đang hoà, hãy chọn đội thắng ván này." : null}
          </p>
          {tied ? (
            <RadioGroup value={earlyWinner} onChange={(e) => setEarlyWinner(e.target.value)}>
              {["A", "B"].map((side) => (
                <FormControlLabel
                  key={side}
                  value={side}
                  control={<Radio />}
                  label={`Đội ${side}: ${teamName(match, side)}`}
                />
              ))}
            </RadioGroup>
          ) : (
            <Alert severity="info" sx={{ my: 2 }}>
              Ván này sẽ tính cho đội <b>{teamName(match, curA > curB ? "A" : "B")}</b>.
            </Alert>
          )}
          <FormControlLabel
            control={
              <Checkbox
                checked={useCurrentScore}
                onChange={(e) => setUseCurrentScore(e.target.checked)}
                disabled={tied}
              />
            }
            label="Ghi đúng tỉ số hiện tại"
          />
          <p className="kit-sub">
            {useCurrentScore
              ? "Tỉ số ván được lưu y như đang hiện."
              : `Nếu không chọn, tỉ số được nâng lên mức thắng tối thiểu theo luật: tới ${
                  rules.pointsToWin
                } điểm, hơn ít nhất ${rules.winByTwo ? 2 : 1} điểm.`}
          </p>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setEarlyOpen(false)}>
            Huỷ
          </Button>
          <Button variant="contained" onClick={confirmEarlyEnd} disabled={useCurrentScore && tied}>
            Chốt ván
          </Button>
        </DialogActions>
      </Dialog>
    </DashboardLayout>
  );
}
