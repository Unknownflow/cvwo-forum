import React from "react";
import { Button, CircularProgress, DialogActions } from "@mui/material";

type Props = {
    handleCancel: () => void;
    isSubmitting: boolean;
    confirmLabel: string;
};

const ModalActions: React.FC<Props> = ({ handleCancel, isSubmitting, confirmLabel }) => (
    <DialogActions>
        <Button variant="outlined" onClick={handleCancel} disabled={isSubmitting}>
            Cancel
        </Button>
        <Button
            type="submit"
            variant="contained"
            color="secondary"
            disabled={isSubmitting}
            startIcon={isSubmitting ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
            {isSubmitting ? "Creating..." : confirmLabel}
        </Button>
    </DialogActions>
);

export default ModalActions;
