// src/slices/selfTournamentAdminApiSlice.js — Giải do người dùng tự tạo trên app (duyệt công khai, tính điểm, lượt AI)
import { apiSlice } from "./apiSlice";

export const selfTournamentAdminApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getSelfTournaments: builder.query({
      query: ({ tab = "pending", q = "" } = {}) => `/admin/self-tournaments?tab=${tab}&q=${encodeURIComponent(q)}`,
      providesTags: ["SelfTournaments"],
    }),
    actSelfTournament: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/self-tournaments/${id}`, method: "PATCH", body }),
      invalidatesTags: ["SelfTournaments"],
    }),
  }),
});

export const { useGetSelfTournamentsQuery, useActSelfTournamentMutation } = selfTournamentAdminApiSlice;
