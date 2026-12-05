import React from "react";
import { Box, Typography } from "@mui/material";

type Props = { message: string; hint?: string };

const EmptyDisplay: React.FC<Props> = ({ message, hint }) => (
    <Box
        role="status"
        sx={{
            width: "100%",
            py: 6,
            px: 3,
            textAlign: "center",
            border: "1px dashed",
            borderColor: "divider",
            borderRadius: 1,
            bgcolor: "background.paper",
        }}
    >
        <Typography fontWeight={600}>{message}</Typography>
        {hint && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                {hint}
            </Typography>
        )}
    </Box>
);

export default EmptyDisplay;
