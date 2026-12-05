import { Button, Container, Paper, Stack, Typography } from "@mui/material";
import React from "react";
import { Link as RouterLink } from "react-router-dom";

const Home: React.FC = () => (
    <Container maxWidth="sm" disableGutters>
        <Paper className="auth-panel" sx={{ textAlign: "center", py: { xs: 4, sm: 6 } }}>
            <Typography variant="h1">Welcome to the NUS Forum!</Typography>
            <Typography color="text.secondary" sx={{ mt: 2, mb: 4, maxWidth: 380, mx: "auto" }}>
                Sign up for an account to engage in discussions with other NUS students!
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} justifyContent="center" spacing={1.5}>
                <Button variant="contained" color="secondary" component={RouterLink} to="/register">
                    Register
                </Button>
                <Button variant="outlined" component={RouterLink} to="/login">
                    Login
                </Button>
            </Stack>
        </Paper>
    </Container>
);

export default Home;
