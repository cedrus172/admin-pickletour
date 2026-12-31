/* eslint-disable react/prop-types */
import { roundRobin, seatHue, groupSeat } from "./model";

export default function GroupsBoard({ groups, topN, spare, onAdd, onRemove, extras, published }) {
  let no = 0;
  return (
    <div className="bp-groups">
      {groups.map((g, i) => {
        const names = g.names?.length
          ? g.names
          : Array.from({ length: g.size }, (_, k) => `Đội ${no + k + 1}`);
        no += g.size;
        const hue = seatHue(groupSeat(1, g.code, 1));
        return (
          <section key={g.key} className="bp-group" style={{ "--h": hue }}>
            <header>
              <b className="bp-badge">{g.code}</b>
              <strong>Bảng {g.code}</strong>
              <span>
                {g.size} đội · {roundRobin(g.size)} trận
              </span>
              {onAdd ? (
                <span className="bp-group-more">
                  <button
                    type="button"
                    aria-label={`Bớt đội bảng ${g.code}`}
                    disabled={!extras[i]}
                    onClick={() => onRemove(i)}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    aria-label={`Thêm đội bảng ${g.code}`}
                    disabled={!spare}
                    onClick={() => onAdd(i)}
                  >
                    +
                  </button>
                </span>
              ) : null}
            </header>
            <ol>
              {names.map((name, k) => (
                <li key={`${name}-${String(k)}`} data-through={(!published && k < topN) || undefined}>
                  <span>{name}</span>
                  {!published && k < topN ? <em>Hạng {k + 1} đi tiếp</em> : null}
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
