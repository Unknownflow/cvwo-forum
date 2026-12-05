import { createTheme } from "@mui/material/styles";

export const forumColors = {
    navy: "#081857",
    ink: "#0c153b",
    canvas: "#eaf0f7",
    paper: "#ffffff",
    muted: "#465674",
    border: "#8b9cba",
    line: "#c1ccdd",
    orange: "#c65000",
    orangeHover: "#a64300",
    orangeTint: "#fff3e8",
};

const theme = createTheme({
    palette: {
        mode: "light",
        primary: { main: forumColors.navy, light: "#284a80", dark: "#041038", contrastText: "#ffffff" },
        secondary: {
            main: forumColors.orange,
            light: "#e57829",
            dark: forumColors.orangeHover,
            contrastText: "#ffffff",
        },
        background: { default: forumColors.canvas, paper: forumColors.paper },
        text: { primary: forumColors.ink, secondary: forumColors.muted },
        divider: forumColors.line,
        success: { main: "#287348" },
        warning: { main: "#946200" },
        error: { main: "#b33335" },
    },
    shape: { borderRadius: 8 },
    typography: {
        fontFamily: '"Public Sans", "Segoe UI", sans-serif',
        h1: { fontSize: "2.75rem", fontWeight: 700, lineHeight: 1.15, letterSpacing: "-0.035em" },
        h4: { fontSize: "2rem", fontWeight: 700, lineHeight: 1.25, letterSpacing: "-0.025em" },
        h5: { fontSize: "1.75rem", fontWeight: 700, lineHeight: 1.3, letterSpacing: "-0.02em" },
        h6: { fontSize: "1.75rem", fontWeight: 700, lineHeight: 1.25, letterSpacing: "-0.025em" },
        body1: { fontSize: "1.125rem", lineHeight: 1.5 },
        body2: { fontSize: "1rem", lineHeight: 1.5 },
        button: { textTransform: "none", fontWeight: 600, fontSize: "1rem", letterSpacing: 0 },
    },
    components: {
        MuiCssBaseline: {
            styleOverrides: {
                ":root": {
                    "--forum-navy": forumColors.navy,
                    "--forum-ink": forumColors.ink,
                    "--forum-canvas": forumColors.canvas,
                    "--forum-muted": forumColors.muted,
                    "--forum-border": forumColors.border,
                    "--forum-line": forumColors.line,
                    "--forum-orange": forumColors.orange,
                    "--forum-orange-hover": forumColors.orangeHover,
                    "--forum-orange-tint": forumColors.orangeTint,
                },
                body: { minWidth: 320, backgroundColor: forumColors.canvas },
                "::selection": { background: "#ffe0c3", color: forumColors.ink },
                ":focus-visible": { outline: `3px solid ${forumColors.orange}`, outlineOffset: 3 },
                input: { caretColor: forumColors.navy },
                textarea: { caretColor: forumColors.navy },
                a: { textUnderlineOffset: "0.2em" },
                "@media (prefers-reduced-motion: reduce)": {
                    "*, *::before, *::after": {
                        animation: "none !important",
                        transition: "none !important",
                        scrollBehavior: "auto !important",
                    },
                },
            },
        },
        MuiButton: {
            defaultProps: { disableElevation: true },
            styleOverrides: {
                root: { minHeight: 44, borderRadius: 6, paddingInline: 18 },
                sizeSmall: { minHeight: 44, fontSize: "1.125rem" },
            },
        },
        MuiIconButton: {
            styleOverrides: { root: { minWidth: 44, minHeight: 44, borderRadius: 6, color: forumColors.navy } },
        },
        MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { backgroundImage: "none" } } },
        MuiCard: {
            styleOverrides: {
                root: {
                    border: `1px solid ${forumColors.border}`,
                    borderRadius: 8,
                    boxShadow: "none",
                    overflowWrap: "anywhere",
                },
            },
        },
        MuiCardContent: {
            styleOverrides: {
                root: {
                    padding: 24,
                    "&:last-child": { paddingBottom: 24 },
                    "@media (max-width: 599px)": { padding: 20, "&:last-child": { paddingBottom: 20 } },
                },
            },
        },
        MuiOutlinedInput: {
            styleOverrides: {
                root: { backgroundColor: "#ffffff", borderRadius: 6 },
                notchedOutline: { borderColor: forumColors.border },
                input: { "&::placeholder": { color: forumColors.muted, opacity: 1 } },
            },
        },
        MuiInputLabel: { styleOverrides: { root: { color: forumColors.muted } } },
        MuiDialog: {
            defaultProps: { fullWidth: true, maxWidth: "sm" },
            styleOverrides: { paper: { borderRadius: 8, margin: 16, width: "calc(100% - 32px)" } },
        },
        MuiDialogTitle: { styleOverrides: { root: { padding: "24px 24px 16px", fontWeight: 700 } } },
        MuiDialogContent: { styleOverrides: { root: { padding: 24 } } },
        MuiDialogActions: { styleOverrides: { root: { padding: "16px 24px 24px", gap: 8 } } },
        MuiAlert: { styleOverrides: { root: { width: "100%", borderRadius: 6 } } },
        MuiTab: { styleOverrides: { root: { textTransform: "none", fontWeight: 600, minHeight: 48 } } },
    },
});

export default theme;
