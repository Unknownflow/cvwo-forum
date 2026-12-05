import { Box, Button, Paper, Typography } from "@mui/material";
import React from "react";
import { Link as RouterLink } from "react-router-dom";
import ErrorIcon from "@mui/icons-material/ErrorOutline";

const PageNotFound: React.FC = () => (
    <Paper className="auth-panel" sx={{ maxWidth: 560, textAlign: "center" }}>
        <ErrorIcon color="primary" sx={{ fontSize: 40, mb: 2 }} />
        <Typography variant="h1" gutterBottom>
            404 error
        </Typography>
        <Typography>The page doesn&apos;t exist.</Typography>
        <Typography color="text.secondary" sx={{ mt: 1 }}>
            Are you sure that the website URL is correct?
        </Typography>
        <Box sx={{ mt: 3 }}>
            <Button variant="contained" component={RouterLink} to="/">
                Return to home
            </Button>
        </Box>
    </Paper>
);

export default PageNotFound;
