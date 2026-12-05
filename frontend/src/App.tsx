import NavBar from "./components/NavBar";
import { UserProvider } from "./context/userContext";
import AppRoutes from "./routes/AppRoutes";
import theme from "./theme";
import React from "react";
import "./App.css";
import { BrowserRouter } from "react-router-dom";
import { ThemeProvider } from "@mui/material/styles";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Box, CssBaseline } from "@mui/material";

export const queryClient = new QueryClient();

const App: React.FC = () => (
    <ThemeProvider theme={theme}>
        <CssBaseline />
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <QueryClientProvider client={queryClient}>
                <UserProvider>
                    <div className="App">
                        <a className="skip-link" href="#main-content">
                            Skip to content
                        </a>
                        <NavBar />
                        <Box component="main" id="main-content" tabIndex={-1} className="page-content">
                            <AppRoutes />
                        </Box>
                    </div>
                </UserProvider>
            </QueryClientProvider>
        </BrowserRouter>
    </ThemeProvider>
);

export default App;
