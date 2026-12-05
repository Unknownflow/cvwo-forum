import { useVerifyUser } from "../hooks/users";
import AuthForm from "../components/AuthForm";
import { Box, Container, Link, Paper, Typography } from "@mui/material";
import React from "react";
import { Link as RouterLink } from "react-router-dom";

const Login: React.FC = () => {
    const verifyUserMutation = useVerifyUser();
    return (
        <Container maxWidth="xs" disableGutters>
            <Paper className="auth-panel">
                <AuthForm mutation={verifyUserMutation} label="sign in" />
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, justifyContent: "center", mt: 3 }}>
                    <Typography variant="body2" color="text.secondary">
                        Don&apos;t have an account?
                    </Typography>
                    <Link variant="body2" component={RouterLink} to="/register" underline="hover">
                        Sign up
                    </Link>
                </Box>
            </Paper>
        </Container>
    );
};

export default Login;
