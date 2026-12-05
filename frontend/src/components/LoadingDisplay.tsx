import { Box, Skeleton } from "@mui/material";
import React from "react";

const LoadingDisplay: React.FC = () => (
    <Box role="status" aria-label="Loading content" sx={{ width: "100%", py: 1 }}>
        {[0, 1].map((item) => (
            <Box
                key={item}
                sx={{ p: 3, mb: 2, bgcolor: "background.paper", borderRadius: 1, border: 1, borderColor: "divider" }}
            >
                <Skeleton animation={false} width="55%" height={28} />
                <Skeleton animation={false} width="90%" sx={{ mt: 1 }} />
                <Skeleton animation={false} width="70%" />
            </Box>
        ))}
    </Box>
);

export default LoadingDisplay;
