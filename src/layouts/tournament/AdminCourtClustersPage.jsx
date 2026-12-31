/* eslint-disable react/prop-types */
// Cụm sân thi đấu: nhiều giải dùng chung một cụm. Mỗi sân giữ một trận hiện tại, cập nhật trực tiếp.
import { useEffect, useState } from "react";
import Icon from "@mui/material/Icon";
import { toast } from "react-toastify";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";

import { Alert, Button, Skeleton, TextField } from "dreamspos/ui";
import {
  Empty,
  Facts,
  MoreMenu,
  PageTop,
  Section,
  StatusTag,
  Tag,
  confirmDialog,
} from "dreamspos/kit";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import Footer from "examples/Footer";
import { useSocket } from "context/SocketContext";
import {
  useAssignMatchToCourtStationMutation,
  useCreateCourtClusterMutation,
  useCreateCourtStationMutation,
  useDeleteCourtClusterMutation,
  useDeleteCourtStationMutation,
  useFreeCourtStationMutation,
  useGetCourtClusterRuntimeQuery,
  useListCourtClustersQuery,
  useUpdateCourtClusterMutation,
  useUpdateCourtStationMutation,
  useListClusterRefereesQuery,
  useAddClusterRefereeMutation,
  useRemoveClusterRefereeMutation,
  useLazyGetClusterRefereeQrQuery,
} from "slices/courtClustersApiSlice";
import {
  AssignDialog,
  ClusterDialog,
  RefereeQrDialog,
  STATION_STATUS,
  StationDialog,
  matchCodeOf,
  matchTeams,
  sid,
} from "./courtClusterDialogs";
import { errorText } from "./liveParts";

/* ── Một dòng kéo thả được. Chỉ tay nắm mới kéo, bấm chỗ khác vẫn bình thường ── */
function SortableRow({ id, className, label, children, ...rest }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  return (
    <li
      ref={setNodeRef}
      className={`kit-item ${className}`}
      data-drag={isDragging || undefined}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...rest}
    >
      <span
        className="al-grip"
        title="Kéo để đổi thứ tự"
        {...attributes}
        {...listeners}
        aria-label={`Kéo để đổi thứ tự ${label}`}
      >
        <Icon>drag_indicator</Icon>
      </span>
      {children}
    </li>
  );
}

function SortableList({ items, onDragEnd, children }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={items.map(sid)} strategy={verticalListSortingStrategy}>
        <ul className="kit-list">{children}</ul>
      </SortableContext>
    </DndContext>
  );
}

const Loading = () => (
  <div className="kit-card-body" aria-busy="true">
    <Skeleton height={44} />
    <Skeleton height={44} />
    <Skeleton height={44} />
  </div>
);

function Referees({ clusterId, cluster }) {
  const [phone, setPhone] = useState("");
  const [qr, setQr] = useState(null);
  const {
    currentData: referees = [],
    isFetching,
    error,
    refetch,
  } = useListClusterRefereesQuery(clusterId);
  const [addReferee, { isLoading: adding }] = useAddClusterRefereeMutation();
  const [removeReferee, { isLoading: removing }] = useRemoveClusterRefereeMutation();
  const [fetchQr, { isFetching: qrLoading }] = useLazyGetClusterRefereeQrQuery();
  const nameOf = (r) => r?.name || r?.fullName || r?.nickname || "Trọng tài";

  const add = async () => {
    const value = phone.trim();
    if (!value) {
      toast.error("Chưa nhập số điện thoại trọng tài");
      return;
    }
    try {
      await addReferee({ clusterId, phone: value }).unwrap();
      setPhone("");
      toast.success("Đã thêm trọng tài");
    } catch (e) {
      toast.error(errorText(e, "Chưa thêm được trọng tài"));
    }
  };
  const remove = async (r) => {
    const ok = await confirmDialog({
      title: `Bỏ ${nameOf(r)} khỏi cụm sân?`,
      text: "Người này không còn chấm được mọi sân trong cụm. Có thể thêm lại bằng số điện thoại.",
      confirm: "Bỏ trọng tài",
      danger: true,
    });
    if (!ok) return;
    try {
      await removeReferee({ clusterId, userId: sid(r) }).unwrap();
      toast.success("Đã bỏ trọng tài khỏi cụm sân");
    } catch (e) {
      toast.error(errorText(e, "Chưa bỏ được trọng tài"));
    }
  };
  const openQr = async () => {
    try {
      setQr(await fetchQr(clusterId).unwrap());
    } catch (e) {
      toast.error(errorText(e, "Chưa lấy được mã QR"));
    }
  };

  return (
    <Section
      title="Trọng tài của cụm"
      desc="Người trong danh sách này chấm được mọi sân của cụm."
      actions={
        <Button
          variant="outlined"
          color="inherit"
          startIcon={<Icon>qr_code_2</Icon>}
          onClick={openQr}
          disabled={qrLoading}
        >
          Mã QR
        </Button>
      }
    >
      <form
        className="al-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <TextField
          size="small"
          fullWidth
          type="tel"
          label="Thêm bằng số điện thoại"
          placeholder="Số đã đăng ký PickleTour"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <Button variant="outlined" type="submit" disabled={adding}>
          Thêm
        </Button>
      </form>
      {error ? (
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={refetch}>
              Tải lại
            </Button>
          }
        >
          Chưa tải được danh sách trọng tài. {errorText(error, "")}
        </Alert>
      ) : null}
      {!error && !referees.length ? (
        <p className="kit-sub" style={{ margin: 0 }}>
          {isFetching ? "Đang tải danh sách trọng tài" : "Chưa có trọng tài nào."}
        </p>
      ) : null}
      {referees.length ? (
        <ul className="kit-list al-people">
          {referees.map((r) => (
            <li key={sid(r)} className="kit-item">
              <div>
                <span className="kit-item-name">{nameOf(r)}</span>
                <div className="kit-sub">
                  {[r?.nickname, r?.phone || r?.email].filter(Boolean).join(" · ") ||
                    "Chưa có thông tin liên hệ"}
                </div>
              </div>
              <Button size="small" color="error" onClick={() => remove(r)} disabled={removing}>
                Bỏ
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {qr ? <RefereeQrDialog data={qr} cluster={cluster} onClose={() => setQr(null)} /> : null}
    </Section>
  );
}

function AdminCourtClustersPage() {
  const socket = useSocket();
  const [socketConnected, setSocketConnected] = useState(Boolean(socket?.connected));
  const [selectedClusterId, setSelectedClusterId] = useState("");
  const [orderedClusters, setOrderedClusters] = useState([]);
  const [orderedStations, setOrderedStations] = useState([]);
  const [dialog, setDialog] = useState(null); // { type: "cluster" | "station" | "assign", item }
  const closeDialog = () => setDialog(null);

  const {
    data: clusters = [],
    isLoading: clustersLoading,
    isFetching: isClustersFetching,
    error: clustersError,
    refetch: refetchClusters,
  } = useListCourtClustersQuery();
  const {
    currentData: runtime,
    isFetching: isRuntimeFetching,
    error: runtimeError,
    refetch: refetchRuntime,
  } = useGetCourtClusterRuntimeQuery(selectedClusterId, { skip: !selectedClusterId });

  const [createCourtCluster] = useCreateCourtClusterMutation();
  const [updateCourtCluster] = useUpdateCourtClusterMutation();
  const [deleteCourtCluster] = useDeleteCourtClusterMutation();
  const [createCourtStation] = useCreateCourtStationMutation();
  const [updateCourtStation] = useUpdateCourtStationMutation();
  const [deleteCourtStation] = useDeleteCourtStationMutation();
  const [assignMatchToCourtStation] = useAssignMatchToCourtStationMutation();
  const [freeCourtStation, { isLoading: isFreeingStation }] = useFreeCourtStationMutation();

  const cluster =
    runtime?.cluster || orderedClusters.find((c) => sid(c) === selectedClusterId) || null;
  const tournaments = runtime?.allowedTournaments || [];
  const matches = runtime?.availableMatches || [];

  useEffect(() => {
    setOrderedClusters(clusters);
  }, [clusters]);
  useEffect(() => {
    setOrderedStations(runtime?.stations || []);
  }, [runtime?.stations]);
  useEffect(() => {
    if (!clusters.length) {
      setSelectedClusterId("");
      return;
    }
    if (!selectedClusterId || !clusters.some((c) => sid(c) === selectedClusterId)) {
      setSelectedClusterId(sid(clusters[0]));
    }
  }, [clusters, selectedClusterId]);

  useEffect(() => {
    if (!socket || !selectedClusterId) return undefined;

    const handleConnect = () => setSocketConnected(true);
    const handleDisconnect = () => setSocketConnected(false);
    const handleClusterUpdate = (payload) => {
      if (sid(payload?.clusterId) === sid(selectedClusterId)) refetchRuntime();
      refetchClusters();
    };
    const handleStationUpdate = (payload) => {
      if (sid(payload?.clusterId) === sid(selectedClusterId)) refetchRuntime();
    };

    setSocketConnected(Boolean(socket.connected));
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.emit("court-cluster:watch", { clusterId: selectedClusterId });
    socket.on("court-cluster:update", handleClusterUpdate);
    socket.on("court-station:update", handleStationUpdate);

    return () => {
      socket.emit("court-cluster:unwatch", { clusterId: selectedClusterId });
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("court-cluster:update", handleClusterUpdate);
      socket.off("court-station:update", handleStationUpdate);
    };
  }, [refetchClusters, refetchRuntime, selectedClusterId, socket]);

  const refreshAll = () => {
    refetchClusters();
    if (selectedClusterId) refetchRuntime();
  };

  const handleClusterSortEnd = async ({ active, over }) => {
    if (!active?.id || !over?.id || sid(active.id) === sid(over.id)) return;
    const oldIndex = orderedClusters.findIndex((item) => sid(item?._id) === sid(active.id));
    const newIndex = orderedClusters.findIndex((item) => sid(item?._id) === sid(over.id));
    const previous = orderedClusters;
    const reordered = arrayMove(orderedClusters, oldIndex, newIndex);
    setOrderedClusters(reordered);
    try {
      for (const [index, cluster] of reordered.entries()) {
        if (Number(cluster?.order || 0) === index + 1) continue;
        await updateCourtCluster({
          id: sid(cluster?._id),
          body: {
            name: cluster?.name || "",
            venueName: cluster?.venueName || "",
            description: cluster?.description || "",
            notes: cluster?.notes || "",
            order: index + 1,
            isActive: cluster?.isActive !== false,
          },
        }).unwrap();
      }
    } catch (error) {
      setOrderedClusters(previous);
      toast.error(errorText(error, "Chưa đổi được thứ tự cụm sân"));
    }
  };

  const handleStationSortEnd = async ({ active, over }) => {
    if (!active?.id || !over?.id || sid(active.id) === sid(over.id) || !selectedClusterId) return;
    const oldIndex = orderedStations.findIndex((item) => sid(item?._id) === sid(active.id));
    const newIndex = orderedStations.findIndex((item) => sid(item?._id) === sid(over.id));
    const previous = orderedStations;
    const reordered = arrayMove(orderedStations, oldIndex, newIndex);
    setOrderedStations(reordered);
    try {
      for (const [index, station] of reordered.entries()) {
        if (Number(station?.order || 0) === index + 1) continue;
        await updateCourtStation({
          clusterId: selectedClusterId,
          stationId: sid(station?._id),
          body: { order: index + 1 },
        }).unwrap();
      }
    } catch (error) {
      setOrderedStations(previous);
      toast.error(errorText(error, "Chưa đổi được thứ tự sân"));
    }
  };

  const saveCluster = async (body) => {
    const editing = dialog.item;
    if (editing) {
      await updateCourtCluster({ id: sid(editing), body }).unwrap();
      toast.success("Đã lưu cụm sân");
      return;
    }
    const created = await createCourtCluster({ ...body, order: clusters.length + 1 }).unwrap();
    setSelectedClusterId(sid(created));
    toast.success("Đã thêm cụm sân");
  };
  const removeCluster = async () => {
    const ok = await confirmDialog({
      title: `Xoá cụm sân ${cluster?.name}?`,
      text: orderedStations.length
        ? `Cụm này đang có ${orderedStations.length} sân. Xoá rồi không khôi phục được. Nếu chỉ tạm nghỉ, hãy tắt cụm.`
        : "Xoá rồi không khôi phục được.",
      confirm: "Xoá cụm sân",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteCourtCluster(selectedClusterId).unwrap();
      toast.success("Đã xoá cụm sân");
      setSelectedClusterId("");
    } catch (e) {
      toast.error(errorText(e, "Chưa xoá được cụm sân"));
    }
  };

  const saveStation = async (body) => {
    const editing = dialog.item;
    if (editing) {
      await updateCourtStation({
        clusterId: selectedClusterId,
        stationId: sid(editing),
        body,
      }).unwrap();
      toast.success("Đã lưu sân");
      return;
    }
    await createCourtStation({
      clusterId: selectedClusterId,
      body: { ...body, order: orderedStations.length + 1 },
    }).unwrap();
    toast.success("Đã thêm sân");
  };
  const removeStation = async (station) => {
    const ok = await confirmDialog({
      title: `Xoá ${station.name}?`,
      text: "Xoá rồi không khôi phục được. Nếu chỉ tạm nghỉ, hãy tắt sân hoặc chuyển sang Bảo trì.",
      confirm: "Xoá sân",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteCourtStation({
        clusterId: selectedClusterId,
        stationId: sid(station),
      }).unwrap();
      toast.success("Đã xoá sân");
    } catch (e) {
      toast.error(errorText(e, "Chưa xoá được sân"));
    }
  };
  const assignMatch = async (matchId) => {
    await assignMatchToCourtStation({ stationId: sid(dialog.item), matchId }).unwrap();
    toast.success("Đã gán trận vào sân");
  };
  const freeStation = async (station) => {
    const ok = await confirmDialog({
      title: `Giải phóng ${station.name}?`,
      text: `Trận ${matchCodeOf(station.currentMatch)} (${matchTeams(
        station.currentMatch
      )}) được gỡ khỏi sân. Trận không bị xoá.`,
      confirm: "Giải phóng sân",
    });
    if (!ok) return;
    try {
      await freeCourtStation(sid(station)).unwrap();
      toast.success("Đã giải phóng sân");
    } catch (e) {
      toast.error(errorText(e, "Chưa giải phóng được sân"));
    }
  };

  let list;
  if (clustersError) {
    list = (
      <div className="kit-card-body">
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={refetchClusters}>
              Tải lại
            </Button>
          }
        >
          Chưa tải được danh sách cụm sân. {errorText(clustersError, "")}
        </Alert>
      </div>
    );
  } else if (clustersLoading) list = <Loading />;
  else if (!clusters.length) {
    list = (
      <Empty
        icon="grid_view"
        title="Chưa có cụm sân nào"
        text="Thêm cụm sân đầu tiên, sau đó chọn cụm này trong phần Thông tin của giải."
      />
    );
  } else {
    list = (
      <SortableList items={orderedClusters} onDragEnd={handleClusterSortEnd}>
        {orderedClusters.map((c) => (
          <SortableRow
            key={sid(c)}
            id={sid(c)}
            label={c.name}
            className="al-cluster"
            data-on={sid(c) === selectedClusterId || undefined}
          >
            <button
              type="button"
              aria-current={sid(c) === selectedClusterId || undefined}
              onClick={() => setSelectedClusterId(sid(c))}
            >
              <span className="kit-item-name">{c.name}</span>
              <span className="kit-sub">{c.venueName || "Chưa có địa điểm"}</span>
            </button>
            {c.isActive === false ? <Tag>Đã tắt</Tag> : null}
          </SortableRow>
        ))}
      </SortableList>
    );
  }

  let courts;
  if (runtimeError) {
    courts = (
      <div className="kit-card-body">
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={refetchRuntime}>
              Tải lại
            </Button>
          }
        >
          Chưa tải được các sân của cụm. {errorText(runtimeError, "")}
        </Alert>
      </div>
    );
  } else if (!runtime) courts = <Loading />;
  else if (!orderedStations.length) {
    courts = (
      <Empty icon="sports_tennis" title="Cụm này chưa có sân" text="Thêm sân để gán trận vào." />
    );
  } else {
    courts = (
      <SortableList items={orderedStations} onDragEnd={handleStationSortEnd}>
        {orderedStations.map((s) => (
          <SortableRow key={sid(s)} id={sid(s)} label={s.name} className="al-station">
            <div>
              <span className="kit-item-name">{s.name}</span>
              <div className="kit-sub">{s.code}</div>
            </div>
            <div>
              <div className="kit-row">
                <StatusTag map={STATION_STATUS} value={s.status || "idle"} />
                {s.isActive === false ? <Tag>Đã tắt</Tag> : null}
              </div>
              {s.currentMatch ? (
                <div className="al-match">
                  <strong>{matchCodeOf(s.currentMatch)}</strong> {matchTeams(s.currentMatch)}
                  <div className="kit-sub">{s.currentMatch.tournament?.name || "Chưa rõ giải"}</div>
                </div>
              ) : (
                <div className="kit-sub al-match">Chưa có trận</div>
              )}
            </div>
            <div className="kit-row">
              <Button
                size="small"
                variant="outlined"
                onClick={() => setDialog({ type: "assign", item: s })}
              >
                {s.currentMatch ? "Đổi trận" : "Gán trận"}
              </Button>
              <MoreMenu
                items={[
                  {
                    label: "Giải phóng sân",
                    icon: "logout",
                    disabled: !s.currentMatch || isFreeingStation,
                    hint: s.currentMatch ? undefined : "Sân chưa có trận",
                    onClick: () => freeStation(s),
                  },
                  {
                    label: "Sửa sân",
                    icon: "edit",
                    onClick: () => setDialog({ type: "station", item: s }),
                  },
                  "-",
                  {
                    label: "Xoá sân",
                    icon: "delete",
                    danger: true,
                    onClick: () => removeStation(s),
                  },
                ]}
              />
            </div>
          </SortableRow>
        ))}
      </SortableList>
    );
  }

  return (
    <DashboardLayout>
      <DashboardNavbar />
      <PageTop
        desc="Một cụm sân có thể dùng chung cho nhiều giải. Kéo biểu tượng chấm ở đầu dòng để đổi thứ tự."
        actions={
          <>
            {socketConnected ? null : (
              <Tag tone="warn" title="Trận và trạng thái sân không tự đổi, bấm Tải lại để cập nhật">
                Mất cập nhật trực tiếp
              </Tag>
            )}
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon>refresh</Icon>}
              onClick={refreshAll}
              disabled={isClustersFetching || isRuntimeFetching}
            >
              Tải lại
            </Button>
            <Button
              variant="contained"
              startIcon={<Icon>add</Icon>}
              onClick={() => setDialog({ type: "cluster" })}
            >
              Thêm cụm sân
            </Button>
          </>
        }
      />
      <div className="al-clusters">
        <Section
          flush
          title={clusters.length ? `${clusters.length} cụm sân` : "Cụm sân"}
          className="al-cluster-list"
        >
          {list}
        </Section>
        {cluster ? (
          <div className="kit-stack">
            <Section
              title={cluster.name}
              desc={cluster.venueName || "Chưa có địa điểm"}
              actions={
                <>
                  {cluster.isActive === false ? (
                    <Tag>Đã tắt</Tag>
                  ) : (
                    <Tag tone="good">Đang dùng</Tag>
                  )}
                  <Button
                    variant="outlined"
                    color="inherit"
                    onClick={() => setDialog({ type: "cluster", item: cluster })}
                  >
                    Sửa
                  </Button>
                  <MoreMenu
                    items={[
                      {
                        label: "Xoá cụm sân",
                        icon: "delete",
                        danger: true,
                        onClick: removeCluster,
                      },
                    ]}
                  />
                </>
              }
            >
              <Facts
                rows={[
                  [
                    "Giải đang dùng cụm này",
                    tournaments.length
                      ? tournaments.map((t) => t.name).join(", ")
                      : "Chưa có giải nào. Chọn cụm sân ở phần Thông tin của giải.",
                  ],
                  cluster.description ? ["Mô tả", cluster.description] : null,
                  cluster.notes ? ["Ghi chú", cluster.notes] : null,
                ]}
              />
            </Section>
            <Section
              flush
              title={orderedStations.length ? `${orderedStations.length} sân` : "Sân trong cụm"}
              actions={
                <Button
                  variant="outlined"
                  startIcon={<Icon>add</Icon>}
                  onClick={() => setDialog({ type: "station" })}
                >
                  Thêm sân
                </Button>
              }
            >
              {courts}
            </Section>
            <Referees key={selectedClusterId} clusterId={selectedClusterId} cluster={cluster} />
          </div>
        ) : null}
      </div>
      <Footer />

      {dialog?.type === "cluster" ? (
        <ClusterDialog cluster={dialog.item} onSave={saveCluster} onClose={closeDialog} />
      ) : null}
      {dialog?.type === "station" ? (
        <StationDialog station={dialog.item} onSave={saveStation} onClose={closeDialog} />
      ) : null}
      {dialog?.type === "assign" ? (
        <AssignDialog
          station={dialog.item}
          matches={matches}
          onSave={assignMatch}
          onClose={closeDialog}
        />
      ) : null}
    </DashboardLayout>
  );
}

export default AdminCourtClustersPage;
