import { RouterProvider } from "react-router";
import { router } from "./routes";
import { AdminSessionProvider } from "./admin/AdminSession";

export default function App() {
  return (
    <AdminSessionProvider>
      <RouterProvider router={router} />
    </AdminSessionProvider>
  );
}
