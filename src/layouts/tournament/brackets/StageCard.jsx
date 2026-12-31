// Thẻ một giai đoạn: tên, thể thức, tiến độ, việc hay làm, menu việc ít làm và danh sách trận.
/* eslint-disable react/prop-types */
import { memo, useMemo, useState } from "react";
import Icon from "@mui/material/Icon";
import { useNavigate } from "react-router-dom";
import { Button, Checkbox } from "dreamspos/ui";
import {
  BRACKET_TYPE,
  Empty,
  MATCH_STATUS,
  MoreMenu,
  Pick,
  StatusTag,
  Tag,
  fmtRating,
} from "dreamspos/kit";
import {
  courtOf,
  groupKeyOf,
  groupTitle,
  idOf,
  isThirdPlace,
  roundTitle,
  ruleText,
  stageSize,
  thirdPlaceLabel,
  timeOf,
  toRounds,
} from "./util";

/* ───────── Một trận ───────── */
function Team({ side, name, scores, winner }) {
  const other = side === "A" ? "b" : "a";
  const mine = side.toLowerCase();
  return (
    <div className="gd-team" data-win={winner === side || undefined} data-tbd={!name.known || undefined}>
      <span className="gd-team-name">
        {name.name}
        {name.note ? <small>{name.note}</small> : null}
        {winner === side ? (
          <Icon role="img" aria-hidden={false} aria-label="Bên thắng" title="Bên thắng">
            check_circle
          </Icon>
        ) : null}
      </span>
      <span className="gd-scores">
        {scores.map((g, i) => (
          // eslint-disable-next-line react/no-array-index-key
          <b key={i} data-win={Number(g[mine]) > Number(g[other]) || undefined}>
            {g[mine] ?? 0}
          </b>
        ))}
      </span>
    </div>
  );
}

const MatchRow = memo(function MatchRow({ mt, stage, model, commonRule, noRank, checked, act }) {
  const code = model.codeOf(mt);
  const scores = Array.isArray(mt.gameScores) ? mt.gameScores : [];
  const winner = mt.status === "finished" ? mt.winner : "";
  const court = courtOf(mt);
  const time = timeOf(mt);
  const refs = model.refereeNames(mt.referee);
  const rule = ruleText(mt.rules);
  const delta = Number(mt.ratingDelta) || 0;
  const extra = [
    rule !== commonRule ? rule : "",
    !noRank && delta ? `Cộng trừ ${fmtRating(delta)} điểm trình` : "",
    !noRank && mt.ratingApplied ? "Đã tính điểm trình" : "",
  ].filter(Boolean);
  return (
    <li className="gd-match" data-on={checked || undefined}>
      <Checkbox
        size="small"
        checked={checked}
        onChange={() => act.toggle(stage, mt)}
        inputProps={{ "aria-label": `Chọn trận ${code}` }}
      />
      <div className="gd-code">
        <strong>{code}</strong>
        {isThirdPlace(mt) ? <small>{thirdPlaceLabel(mt)}</small> : null}
        {mt.video ? (
          <a href={mt.video} target="_blank" rel="noopener noreferrer">
            <Icon>play_circle</Icon>
            Video
          </a>
        ) : null}
      </div>
      <div className="gd-teams">
        <Team side="A" name={model.sideOf(mt, "A")} scores={scores} winner={winner} />
        <Team side="B" name={model.sideOf(mt, "B")} scores={scores} winner={winner} />
        {extra.length ? <small className="gd-extra">{extra.join(" · ")}</small> : null}
      </div>
      <div className="gd-state">
        <StatusTag map={MATCH_STATUS} value={mt.status} />
      </div>
      <div className="gd-where">
        <span data-none={!court || undefined}>{court || "Chưa có sân"}</span>
        <small className="kit-num">{time || "Chưa hẹn giờ"}</small>
      </div>
      <div className="gd-ref">
        <span data-none={!refs || undefined}>{refs || "Chưa có trọng tài"}</span>
      </div>
      <div className="gd-do">
        <button
          type="button"
          className="kit-icon"
          aria-label={`Sửa trận ${code}`}
          title="Sửa trận"
          onClick={() => act.editMatch(stage, mt)}
        >
          <Icon>edit</Icon>
        </button>
        <MoreMenu
          label={`Thao tác khác với trận ${code}`}
          items={[
            { label: "Xem chi tiết trận", icon: "open_in_full", to: `/admin/matches/${mt._id}` },
            mt.video && {
              label: "Mở video",
              icon: "open_in_new",
              onClick: () => window.open(mt.video, "_blank", "noopener"),
            },
            mt.video && {
              label: "Chép đường dẫn video",
              icon: "content_copy",
              onClick: () => act.copyVideo(mt),
            },
            mt.video &&
              stage.type === "group" && {
                label: "Cắt riêng video trận này",
                hint: "Cắt từ video dài rồi đưa lên Google Drive",
                icon: "content_cut",
                onClick: () => act.cutVideo(mt),
              },
            "-",
            {
              label: "Xoá trận",
              icon: "delete",
              danger: true,
              onClick: () => act.deleteMatch(stage, mt),
            },
          ]}
        />
      </div>
    </li>
  );
});

/* Luật xuất hiện nhiều nhất: in một lần ở đầu thẻ, trận nào khác mới ghi riêng */
const commonRuleOf = (list) => {
  const count = {};
  list.forEach((m) => {
    const text = ruleText(m.rules);
    if (text) count[text] = (count[text] || 0) + 1;
  });
  return Object.keys(count).sort((a, b) => count[b] - count[a])[0] || "";
};

const sectionsOf = (stage, list) => {
  const isGroup = stage.type === "group";
  const map = new Map();
  list.forEach((m) => {
    const key = isGroup ? String(groupKeyOf(m)) : Number(m.round || 1);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(m);
  });
  const rows = [...map.entries()].map(([key, matches]) => ({
    key,
    title: isGroup
      ? groupTitle(key)
      : `${roundTitle(stage, key)}${matches.length > 1 && matches.some(isThirdPlace) ? " và tranh hạng ba" : ""}`,
    matches,
  }));
  return rows.sort((a, b) =>
    isGroup
      ? a.key.localeCompare(b.key, "vi", { numeric: true, sensitivity: "base" })
      : a.key - b.key
  );
};

/* ───────── Thẻ giai đoạn ───────── */
export default function StageCard({
  stage,
  model,
  filter,
  filtering,
  open,
  onToggle,
  selected,
  noRank,
  canPreassign,
  busy,
  act,
}) {
  const navigate = useNavigate();
  const [part, setPart] = useState("");
  const all = model.matchesOf(stage._id);
  const isGroup = stage.type === "group";
  const isElim = stage.type === "roundElim";
  const isKnockout = stage.type === "knockout";

  const { commonRule, parts, doneOf } = useMemo(() => {
    const sections = sectionsOf(stage, all);
    return {
      commonRule: commonRuleOf(all),
      parts: sections,
      doneOf: new Map(
        sections.map((s) => [s.key, s.matches.filter((m) => m.status === "finished").length])
      ),
    };
  }, [stage, all]);

  const picked = parts.some((s) => String(s.key) === part) ? part : "";
  const shown = parts
    .filter((s) => !picked || String(s.key) === picked)
    .map((s) => ({ ...s, visible: s.matches.filter(filter) }))
    .filter((s) => s.visible.length);
  const visible = shown.flatMap((s) => s.visible);

  const finished = all.filter((m) => m.status === "finished").length;
  const live = all.filter((m) => m.status === "live").length;
  const visibleIds = new Set(visible.map(idOf));
  const chosen = all.filter((m) => selected.has(idOf(m)));
  const hidden = chosen.filter((m) => !visibleIds.has(idOf(m))).length;
  const chosenHere = chosen.length - hidden;
  const size = stageSize(stage);
  // Playoff dừng giữa chừng: số vòng là số vòng đã dựng, không phải số vòng tới chung kết
  const built = stage.type === "roundElim" ? Math.max(0, ...all.map((m) => Number(m.round) || 1)) : 0;
  const rounds = built || Number(stage?.meta?.maxRounds) || toRounds(size);
  const facts = [
    `Giai đoạn ${stage.stage ?? 1}`,
    isGroup && (stage.groups?.length || parts.length)
      ? `${stage.groups?.length || parts.length} bảng`
      : "",
    size
      ? `${size} đội, ${rounds} vòng`
      : "",
    commonRule,
  ].filter(Boolean);

  const tournamentId = stage.tournament?._id;
  const state = { bracketName: stage.name, tournamentName: stage.tournament?.name };
  const goto = (path) => navigate(`/admin/brackets/${stage._id}/${path}?t=${tournamentId}`, { state });
  const canBuild = isElim && !all.length;
  const advance = {
    label: "Lấy đội từ giai đoạn trước",
    hint: "Xem trước rồi tạo trận hoặc phiên bốc thăm",
    icon: "input",
    onClick: () => act.open("advance", stage),
  };
  const preassign = {
    label: isGroup ? "Xếp đội vào bảng" : "Xếp đội vào cặp",
    icon: "grid_view",
    onClick: () => goto("preassign"),
  };
  const hasPreassign = canPreassign && (isGroup || isElim);

  // Việc hay làm nhất của từng thể thức nằm ngay ngoài, phần còn lại trong menu
  let mainAction = null;
  if (canBuild) {
    mainAction = {
      label: "Dựng trận",
      icon: "account_tree",
      onClick: () => act.buildElim(stage),
      disabled: busy.building,
    };
  } else if (hasPreassign) mainAction = preassign;
  else if (isKnockout) mainAction = advance;

  const small = (a) => (
    <Button
      key={a.label}
      size="small"
      variant="outlined"
      color="inherit"
      startIcon={<Icon>{a.icon}</Icon>}
      onClick={a.onClick}
      disabled={a.disabled}
    >
      {a.label}
    </Button>
  );

  let rankHint = "Kết quả sẽ không cộng, trừ điểm trình";
  if (stage.noRankDelta) rankHint = "Kết quả giai đoạn này đang không tính điểm";
  else if (noRank) rankHint = "Cả giải đang tắt, đổi ở cuối trang";

  let emptyText = "Chưa có trận nào. Tạo từng trận, hoặc lấy đội từ giai đoạn trước.";
  if (canBuild) emptyText = "Chưa có trận nào. Bấm Dựng trận để tạo vòng 1 theo quy mô đã đặt.";
  else if (isGroup) emptyText = "Chưa có trận nào. Xếp đội vào bảng trước, sau đó bốc thăm và tạo trận.";

  const panelId = `giai-doan-${stage._id}`;
  return (
    <section className="kit-card gd-stage" aria-label={stage.name}>
      <header className="gd-stage-head">
        <button
          type="button"
          className="gd-toggle"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
        >
          <Icon>chevron_right</Icon>
          <span className="gd-stage-name">{stage.name}</span>
        </button>
        <div className="gd-tags">
          <StatusTag map={BRACKET_TYPE} value={stage.type} />
          {live ? <Tag tone="bad">{live} trận đang đấu</Tag> : null}
          {noRank ? <Tag>Không tính điểm trình</Tag> : null}
        </div>
        <p className="gd-facts">{facts.join(" · ")}</p>
        <div className="gd-progress">
          <span className="kit-num">
            {all.length ? (
              <>
                <b>{finished}</b>/{all.length} trận xong
              </>
            ) : (
              "Chưa có trận"
            )}
          </span>
          <i aria-hidden="true">
            <i style={{ width: all.length ? `${(finished / all.length) * 100}%` : 0 }} />
          </i>
        </div>
        <div className="gd-actions">
          {mainAction ? small(mainAction) : null}
          {small({ label: "Tạo trận", icon: "add", onClick: () => act.open("createMatch", stage) })}
          {small({ label: "Xếp sân", icon: "stadium", onClick: () => goto("courts") })}
          <MoreMenu
            label={`Thao tác khác với ${stage.name}`}
            items={[
              {
                label: "Sửa giai đoạn",
                hint: "Tên, thể thức, thứ tự, quy mô",
                icon: "edit",
                onClick: () => act.open("editStage", stage),
              },
              {
                label: "Tải lại danh sách trận",
                icon: "refresh",
                disabled: busy.refreshing,
                onClick: () => act.refresh(stage),
              },
              "-",
              mainAction !== advance && advance,
              {
                label: "Điền đội vào nhánh đã dựng",
                hint: isKnockout
                  ? "Đặt đội đi tiếp vào đúng chỗ ở vòng 1"
                  : "Chỉ dùng cho giai đoạn loại trực tiếp",
                icon: "bolt",
                disabled: !isKnockout,
                onClick: () => act.open("feed", stage),
              },
              isElim
                ? {
                    label: "Thêm một vòng playoff",
                    icon: "playlist_add",
                    disabled: busy.building,
                    onClick: () => act.appendElim(stage),
                  }
                : {
                    label: "Tạo vòng sau",
                    hint: "Ghép bên thắng của các trận vòng cuối",
                    icon: "playlist_add",
                    onClick: () => act.open("nextRound", stage),
                  },
              hasPreassign && mainAction !== preassign && preassign,
              canPreassign &&
                isGroup && {
                  label: "Đổi số suất mỗi bảng",
                  hint: "Khi chưa bốc thăm và chưa có trận",
                  icon: "tune",
                  onClick: () => act.open("groupStructure", stage),
                },
              isGroup && {
                label: "Chèn đội và bù trận",
                hint: "Thêm đội đến muộn vào bảng đang đấu",
                icon: "person_add",
                onClick: () => goto("groups/insert"),
              },
              "-",
              {
                label: stage.noRankDelta ? "Bật tính điểm trình" : "Tắt tính điểm trình",
                hint: rankHint,
                icon: stage.noRankDelta ? "trending_up" : "trending_flat",
                onClick: () => act.setNoRank(stage, !stage.noRankDelta),
              },
              "-",
              {
                label: "Xoá mọi trận",
                hint: "Giữ lại giai đoạn",
                icon: "delete_sweep",
                danger: true,
                disabled: busy.clearing || !all.length,
                onClick: () => act.clearMatches(stage),
              },
              {
                label: "Xoá giai đoạn",
                hint: "Xoá luôn mọi trận bên trong",
                icon: "delete",
                danger: true,
                onClick: () => act.deleteStage(stage),
              },
            ]}
          />
        </div>
      </header>

      <div id={panelId} hidden={!open}>
        {open && !all.length ? <p className="gd-none">{emptyText}</p> : null}
        {open && all.length ? (
          <>
            <div className="gd-bar" data-on={chosen.length > 0 || undefined}>
              <label className="gd-all">
                <Checkbox
                  size="small"
                  checked={visible.length > 0 && chosenHere === visible.length}
                  indeterminate={chosenHere > 0 && chosenHere < visible.length}
                  disabled={!visible.length}
                  onChange={(e) => act.selectMany(stage, visible, e.target.checked)}
                />
                {chosen.length
                  ? `Đã chọn ${chosen.length} trận${hidden ? `, ${hidden} trận đang bị lọc ẩn` : ""}`
                  : `Chọn cả ${visible.length} trận`}
              </label>
              {chosen.length ? (
                <div className="kit-row">
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    onClick={() => act.open("bulkReferee", stage, { ids: chosen.map(idOf) })}
                  >
                    Gán trọng tài
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    disabled={busy.deleting}
                    onClick={() => act.deleteMany(stage, chosen, hidden)}
                  >
                    Xoá trận đã chọn
                  </Button>
                  <button type="button" className="kit-link" onClick={() => act.clearSelection(stage)}>
                    Bỏ chọn
                  </button>
                </div>
              ) : null}
              {parts.length > 1 ? (
                <Pick
                  label={isGroup ? "Bảng" : "Vòng"}
                  value={picked}
                  onChange={setPart}
                  options={[
                    { value: "", label: "Tất cả" },
                    ...parts.map((s) => ({
                      value: String(s.key),
                      label: isGroup ? s.title.replace(/^Bảng /, "") : s.title,
                    })),
                  ]}
                />
              ) : null}
            </div>
            {shown.map((s) => (
              <div className="gd-part" key={s.key}>
                <h6>
                  {s.title}
                  <span className="kit-num">
                    {`${doneOf.get(s.key)}/${s.matches.length} trận xong`}
                    {s.visible.length < s.matches.length ? `, đang hiện ${s.visible.length}` : ""}
                  </span>
                </h6>
                <ul>
                  {s.visible.map((mt) => (
                    <MatchRow
                      key={mt._id}
                      mt={mt}
                      stage={stage}
                      model={model}
                      commonRule={commonRule}
                      noRank={noRank}
                      checked={selected.has(idOf(mt))}
                      act={act}
                    />
                  ))}
                </ul>
              </div>
            ))}
            {visible.length ? null : (
              <Empty
                icon="search_off"
                title="Không có trận nào khớp"
                text={filtering ? "Đổi điều kiện lọc ở đầu trang." : ""}
              />
            )}
          </>
        ) : null}
      </div>
    </section>
  );
}
