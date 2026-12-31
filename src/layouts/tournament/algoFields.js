// Tên và lời giải thích bằng tiếng Việt cho các tham số bốc thăm.
// Khoá là đường dẫn trường do máy chủ khai báo (GET /d/draw/settings/schema), giá trị gửi đi giữ nguyên.
// Trường máy chủ thêm mới mà chưa có ở đây vẫn hiện trong nhóm "Khác" với tên gốc.
export const GROUPS = [
  {
    key: "split",
    title: "Chia bảng",
    desc: "Mỗi bảng bao nhiêu đội và xử lý thế nào khi số đội không chia hết.",
    fields: {
      "planner.groupSize": ["Số đội mỗi bảng", "Nhập 0 để hệ thống tự tính."],
      "planner.groupCount": ["Số bảng", "Nhập 0 để tự tính theo số đội và cỡ bảng."],
      "planner.minSize": [
        "Bảng nhỏ nhất",
        "Số đội ít nhất khi phải thu nhỏ bảng. Nên từ 3 trở lên.",
      ],
      "planner.maxSize": ["Bảng lớn nhất", "Số đội nhiều nhất khi phải nới bảng."],
      "planner.underflowPolicy": [
        "Khi thiếu đội",
        "Số chỗ trong các bảng nhiều hơn số đội đăng ký.",
        { shrink: "Thu nhỏ bảng", byes: "Giữ cỡ bảng, chỗ trống được miễn đấu" },
      ],
      "planner.overflowPolicy": [
        "Khi thừa đội",
        "Số đội đăng ký nhiều hơn số chỗ trong các bảng.",
        { grow: "Thêm đội vào một vài bảng", extraGroup: "Mở thêm một bảng" },
      ],
      "planner.byePolicy": [
        "Suất miễn đấu",
        "Chọn thêm chủ động khi muốn mọi bảng có cùng số đội.",
        { none: "Chỉ khi bắt buộc", pad: "Chủ động thêm để các bảng bằng nhau" },
      ],
      "planner.allowUneven": [
        "Cho phép các bảng lệch nhau một đội",
        "Ví dụ 18 đội, cỡ bảng 5: hai bảng 5 đội và hai bảng 4 đội.",
      ],
    },
  },
  {
    key: "level",
    title: "Cân bằng trình độ",
    desc: "Giữ cho các bảng và các cặp đấu không chênh nhau quá nhiều.",
    fields: {
      "scorer.constraints.balanceSkillAcrossGroups": [
        "Cân trình độ giữa các bảng",
        "Trình trung bình của các bảng gần bằng nhau.",
      ],
      "scorer.constraints.balanceSkillInPair": [
        "Ghép đối thủ ngang trình ở vòng loại trực tiếp",
        "Ưu tiên hai đội có trình gần nhau.",
      ],
      "scorer.constraints.targetGroupAvgSkill": [
        "Trình trung bình mong muốn của mỗi bảng",
        "Từ 0 đến 1. Để 0,5 nếu chỉ cần các bảng gần nhau.",
      ],
      "scorer.constraints.pairTargetSkillDiff": [
        "Mức chênh trình cho phép trong một cặp",
        "Từ 0 đến 1. Càng nhỏ càng ngang sức, thường dùng 0,1 đến 0,2.",
      ],
    },
  },
  {
    key: "seed",
    title: "Hạt giống và gặp lại",
    fields: {
      "scorer.constraints.protectTopSeeds": [
        "Số đội hạt giống được tách nhau",
        "Nhập 4 thì bốn đội mạnh nhất không chung bảng. Nhập 0 để tắt.",
      ],
      "scorer.constraints.maxRoundsSeedSeparation": [
        "Hạt giống gặp nhau sớm nhất từ",
        "Áp dụng cho sơ đồ loại trực tiếp, tuỳ số đội trong nhánh.",
        {
          0: "Vòng nào cũng được",
          1: "Khoảng tứ kết",
          2: "Khoảng bán kết",
          3: "Khoảng chung kết",
          4: "Chung kết, tách xa nhất",
        },
      ],
      "scorer.constraints.avoidRematchWithinDays": [
        "Tránh gặp lại trong (ngày)",
        "Hai đội vừa gặp nhau trong số ngày này sẽ không bị ghép lại. Nhập 0 để tắt.",
      ],
    },
  },
  {
    key: "pots",
    title: "Bốc theo rổ",
    desc: "Xếp đội vào các rổ theo trình rồi rải đều mỗi rổ vào các bảng.",
    fields: {
      "scorer.constraints.usePots": ["Bốc theo rổ", "Bật khi cần mỗi bảng có đủ các mức trình."],
      "scorer.constraints.potCount": ["Số rổ", "Thường từ 4 đến 8."],
      "scorer.constraints.potBy": [
        "Xếp rổ theo",
        "Tên cột dữ liệu: skill (trình), elo hoặc rank (hạng). Nhập sai tên thì bỏ qua.",
      ],
    },
  },
  {
    key: "advanced",
    title: "Tham số nâng cao",
    desc: "Trọng số từ 0 đến 3: càng cao thì tiêu chí càng được ưu tiên, 0 là bỏ qua tiêu chí.",
    fold: true,
    fields: {
      "scorer.weights.skillAvgVariance": [
        "Trọng số: các bảng đều trình",
        "So trình trung bình giữa các bảng.",
      ],
      "scorer.weights.skillStd": [
        "Trọng số: trong một bảng đều trình",
        "So trình các đội cùng bảng.",
      ],
      "scorer.weights.potClash": [
        "Trọng số: tránh cùng rổ chung bảng",
        "Để 0 nếu không bốc theo rổ.",
      ],
      "scorer.weights.seedClash": ["Trọng số: tách hạt giống", "Tránh để đội mạnh gặp nhau sớm."],
      "scorer.weights.rematch": ["Trọng số: tránh gặp lại", "Đi cùng số ngày ở mục Tránh gặp lại."],
      "scorer.weights.koSkillDiff": [
        "Trọng số: cặp loại trực tiếp ngang trình",
        "Đi cùng mức chênh trình cho phép.",
      ],
      "scorer.randomness": [
        "Độ ngẫu nhiên",
        "Từ 0 đến 0,2. Nhập 0 thì luôn theo thuật toán, 0,05 đến 0,1 cho nhiều phương án hơn.",
      ],
      seed: [
        "Mã tái lập kết quả",
        "Nhập 0 thì mỗi lần bốc ra kết quả khác. Nhập một số cố định thì lần sau bốc lại đúng kết quả cũ.",
      ],
      "scorer.lookahead.enabled": [
        "Tính trước nhiều bước",
        "Tránh hết chỗ hợp lệ ở cuối buổi bốc. Bốc chậm hơn một chút.",
      ],
      "scorer.lookahead.width": [
        "Số phương án xét ở mỗi bước",
        "Từ 1 đến 20, thường 5 đến 8 là đủ.",
      ],
    },
  },
];
