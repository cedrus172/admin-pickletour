/**
=========================================================
* PickleTour React - v2.2.0
=========================================================

* Product Page: https://www.creative-tim.com/product/material-dashboard-react
* Copyright 2023 Creative Tim (https://www.creative-tim.com)

Coded by www.creative-tim.com

=========================================================

* The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
*/

import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "App";

// PickleTour React Context Provider
import { MaterialUIControllerProvider } from "context";
import { Provider } from "react-redux";
import { store } from "./store";
import { ToastContainer } from "react-toastify";
import { CacheProvider } from "@emotion/react";
import emotionCache from "dreamspos/emotionCache";
import dayjs from "dayjs";
import "dayjs/locale/vi";
// Giao diện DreamsPOS: Bootstrap 5 + style.css của theme, rồi lớp tương thích với các trang MUI
import "assets/dreamspos/css/bootstrap.min.css";
import "assets/dreamspos/css/style.css";
import "dreamspos/compat.css";
import "dreamspos/ui/ui.css";
import "dreamspos/kit/kit.css";
import "react-toastify/dist/ReactToastify.css";
import { SocketProvider } from "context/SocketContext";
import "react-quill/dist/quill.snow.css";
// "5 phút trước" thay cho "5 minutes ago" trên mọi trang
dayjs.locale("vi");

const container = document.getElementById("app");
const root = createRoot(container);

root.render(
  <CacheProvider value={emotionCache}>
    <Provider store={store}>
      <BrowserRouter>
        <SocketProvider>
          <MaterialUIControllerProvider>
            <App />
            <ToastContainer
              position="top-right"
              autoClose={3000}
              hideProgressBar={false}
              newestOnTop={false}
              closeOnClick
              pauseOnHover
              draggable
              theme="colored"
              limit={3}
            />
          </MaterialUIControllerProvider>
        </SocketProvider>
      </BrowserRouter>
    </Provider>
  </CacheProvider>
);
