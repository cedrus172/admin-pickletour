// Bài kể chuyện giải: AI đọc kết quả các trận rồi viết tóm tắt, điểm nhấn và lời đăng mạng xã hội.
/* eslint-disable react/prop-types */
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";

import { Alert, Button, CircularProgress, LinearProgress } from "dreamspos/ui";
import {
  confirmDialog,
  Empty,
  Facts,
  fmtDateTime,
  fmtNumber,
  Fold,
  PageTop,
  Section,
  Stats,
  Tag,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import TournamentTabs from "layouts/tournament/TournamentTabs";
import {
  useGenerateBracketStoryMutation,
  useGetBracketStoryQuery,
} from "slices/bracketStoryApiSlice";
import "./bracketStory.css";

const listify = (value) => (Array.isArray(value) ? value : [value]).filter(Boolean);
const errorText = (err, fallback) => err?.data?.message || err?.error || fallback;

// Bản dựng sẵn của máy chủ còn lẫn vài chữ tiếng Anh, đổi lại khi hiện cho dễ đọc.
const readable = (value) =>
  String(value ?? "")
    .replace(/^AI Bracket Story:\s*/i, "")
    .replace(/\s*\((roundElim|knockout|group|round_robin|double_elim|swiss)\)/g, "")
    .replace(/bản fallback/gi, "bản dựng sẵn")
    .replace(/\bbản story\b/gi, (m) => (m[0] === "B" ? "Bài viết" : "bài viết"))
    .replace(/\bstory\b/gi, "bài viết")
    .replace(/\b(\d+) bracket\b/gi, "$1 giai đoạn")
    .replace(/\bbracket\b/gi, "sơ đồ thi đấu");

async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("Trình duyệt không cho chép. Bôi đen đoạn chữ rồi chép tay.");
  }
}

function Points({ title, items, children }) {
  const rows = listify(items);
  return (
    <Section title={title}>
      {rows.length ? (
        <ul className="bs-points">
          {rows.map((item, index) => (
            // eslint-disable-next-line react/no-array-index-key
            <li key={index}>{readable(item)}</li>
          ))}
        </ul>
      ) : (
        <span className="kit-sub">Bài viết không có phần này.</span>
      )}
      {children}
    </Section>
  );
}

export default function BracketStoryPage() {
  const { id } = useParams();
  const { data, isLoading, isFetching, error, refetch } = useGetBracketStoryQuery(id, {
    skip: !id,
  });
  const [generateStory, { isLoading: isGenerating }] = useGenerateBracketStoryMutation();

  const doc = data?.story || null;
  const story = doc?.story || {};
  const metrics = (data?.sourceSummary || doc?.sourceSummary || {})?.metrics || {};
  const hasStory = Boolean(doc?._id);
  const byAi = doc?.source === "ai";
  const pending = Number(metrics.pendingMatches || 0);

  const handleGenerate = async () => {
    if (
      hasStory &&
      !(await confirmDialog({
        title: "Viết lại bài?",
        text: "AI đọc lại kết quả mới nhất và viết một bài khác. Trang này sẽ hiện bài mới thay cho bài đang xem.",
        confirm: "Viết lại",
      }))
    )
      return;
    try {
      const result = await generateStory({ tournamentId: id }).unwrap();
      if (result?.story?.source === "ai") toast.success("AI đã viết xong bài.");
      else toast.info("AI chưa trả lời được, hệ thống đã dựng một bài từ số liệu có sẵn.");
    } catch (err) {
      toast.error(errorText(err, "Không viết được bài. Thử lại sau ít phút."));
    }
  };

  const writeButton = (
    <Button
      variant="contained"
      startIcon={isGenerating ? <CircularProgress size={18} color="inherit" /> : undefined}
      onClick={handleGenerate}
      disabled={isLoading || isFetching || isGenerating || !id}
    >
      {isGenerating ? "AI đang viết…" : hasStory ? "Viết lại bài" : "Viết bài bằng AI"}
    </Button>
  );

  const title = readable(story.title) || "Bài viết về giải";
  const summary = readable(story.summary);
  const caption = readable(story.socialCaption);

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="AI đọc kết quả các trận của giải rồi viết tóm tắt, điểm nhấn và lời đăng mạng xã hội."
        actions={hasStory ? writeButton : null}
      />
      <TournamentTabs id={id} active="bracket-story" />
      <div className="kit-stack">
        {isGenerating ? <LinearProgress /> : null}

        {error ? (
          <Alert
            severity="error"
            action={
              <Button size="small" color="inherit" onClick={refetch}>
                Tải lại
              </Button>
            }
          >
            {errorText(error, "Không tải được bài viết của giải này.")}
          </Alert>
        ) : null}

        {isLoading ? (
          <Section>
            <LinearProgress />
          </Section>
        ) : null}

        {!isLoading && !error ? (
          <Stats
            items={[
              { label: "Giai đoạn", value: fmtNumber(metrics.brackets) },
              { label: "Đăng ký", value: fmtNumber(metrics.registrations) },
              {
                label: "Trận đã xong",
                value: `${fmtNumber(metrics.completedMatches)}/${fmtNumber(metrics.totalMatches)}`,
              },
              { label: "Trận còn lại", value: fmtNumber(metrics.pendingMatches) },
            ]}
          />
        ) : null}

        {!isLoading && !error && !hasStory ? (
          <Section>
            <Empty
              icon="auto_stories"
              title="Giải này chưa có bài viết"
              text={
                pending
                  ? `Còn ${fmtNumber(
                      pending
                    )} trận chưa xong. Viết bây giờ vẫn được, sau này có kết quả mới thì viết lại.`
                  : "AI sẽ đọc các giai đoạn, trận đấu và điểm số để viết bài."
              }
              action={writeButton}
            />
          </Section>
        ) : null}

        {hasStory && !error ? (
          <>
            {!byAi ? (
              <Alert severity="warning">
                AI chưa viết được bài này nên hệ thống dựng tạm từ số liệu có sẵn. Bấm “Viết lại
                bài” để thử lại với AI.
              </Alert>
            ) : null}

            <Section
              title="Bài tóm tắt"
              actions={
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  onClick={() =>
                    copy([title, summary].filter(Boolean).join("\n\n"), "Đã chép bài tóm tắt.")
                  }
                >
                  Chép
                </Button>
              }
            >
              <div className="bs-lead">
                <h4>{title}</h4>
                <p>{summary || "Bài viết không có phần tóm tắt."}</p>
                <div className="bs-meta">
                  <Tag tone={byAi ? "purple" : "warn"}>{byAi ? "AI viết" : "Dựng từ số liệu"}</Tag>
                  <span>Viết lúc {fmtDateTime(doc?.createdAt, "chưa rõ")}</span>
                </div>
              </div>
            </Section>

            <Section
              title="Lời đăng mạng xã hội"
              desc="Chép rồi dán vào bài đăng Facebook, Zalo."
              actions={
                caption ? (
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    onClick={() => copy(caption, "Đã chép lời đăng.")}
                  >
                    Chép
                  </Button>
                ) : null
              }
            >
              {caption ? (
                <p className="bs-caption">{caption}</p>
              ) : (
                <span className="kit-sub">Bài viết không có phần này.</span>
              )}
            </Section>

            <div className="bs-grid">
              <Points title="Điểm nhấn" items={story.keyHighlights} />
              <Points title="Trận đáng chú ý" items={story.notableMatches} />
              <Points title="Hành trình của đội nổi bật" items={story.championPath} />
              <Points title="Từng giai đoạn" items={story.bracketOverview} />
            </div>

            <Points title="Ghi chú cho quản trị viên" items={story.adminNotes}>
              <div className="bs-tech">
                <Fold>
                  <Facts
                    rows={[
                      ["Mô hình AI", doc?.model || "Chưa chạy"],
                      ["Nguồn bài viết", doc?.source || "Chưa rõ"],
                      doc?.aiError ? ["Lỗi AI trả về", doc.aiError] : null,
                    ]}
                  />
                </Fold>
              </div>
            </Points>
          </>
        ) : null}
      </div>
      <Footer />
    </DashboardLayout>
  );
}
