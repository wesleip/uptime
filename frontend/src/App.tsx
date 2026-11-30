import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import AppRoutes from "./routes/AppRoutes";
import { ThemeProvider } from "./contexts/ThemeContext";
import { NotificationProvider } from "./contexts/NotificationContext";
import { BrandProvider } from "./components/brand/BrandProvider";

function App() {
  return (
    <ThemeProvider>
      <BrandProvider>
        <NotificationProvider>
          <BrowserRouter>
            <AppRoutes />
            <Toaster
              position="bottom-right"
              gutter={8}
              toastOptions={{
                duration: 4000,
                style: { fontSize: "0.875rem" },
              }}
            />
          </BrowserRouter>
        </NotificationProvider>
      </BrandProvider>
    </ThemeProvider>
  );
}

export default App;
