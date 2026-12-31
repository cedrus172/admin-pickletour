// Clip dọc 9:16 tự cắt từ pha hay: hàng chờ duyệt
import { apiSlice } from "./apiSlice";

export const shortClipAdminApiSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getShortClips: builder.query({
      query: ({ status = "ready", page = 1 } = {}) => `/admin/short-clips?status=${status}&page=${page}`,
      providesTags: ["ShortClips"],
    }),
    getShortClipPages: builder.query({ query: () => "/admin/short-clips/pages" }),
    actShortClip: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/short-clips/${id}`, method: "PATCH", body }),
      invalidatesTags: ["ShortClips"],
    }),
    findShortClips: builder.mutation({
      query: () => ({ url: "/admin/short-clips/find", method: "POST" }),
      invalidatesTags: ["ShortClips"],
    }),
  }),
});

export const {
  useGetShortClipsQuery,
  useLazyGetShortClipPagesQuery,
  useActShortClipMutation,
  useFindShortClipsMutation,
} = shortClipAdminApiSlice;
