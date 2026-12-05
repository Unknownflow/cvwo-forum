import {
    CircularProgress,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
} from "@mui/material";
import React, { useId, useState } from "react";

type Props = {
    handleStartEdit: () => void;
    handleDelete: () => void;
    isLoading: boolean;
    isPending: boolean;
    type: string;
};

const ViewModeAction: React.FC<Props> = ({ handleStartEdit, handleDelete, isLoading, isPending, type }) => {
    const editLabel = `Edit ${type}`;
    const deleteLabel = `Delete ${type}`;
    const [isDialogOpen, setIsDialogOpen] = useState<boolean>(false);
    const titleId = useId();

    const handleDialogClose = () => setIsDialogOpen(false);
    const handleDialogOpen = () => setIsDialogOpen(true);

    const handleConfirmDelete = () => {
        handleDialogClose();
        handleDelete();
    };

    return (
        <>
            <Button
                size="small"
                color="secondary"
                onClick={handleStartEdit}
                disabled={isLoading}
                aria-label={editLabel}
            >
                Edit
            </Button>
            <Button
                size="small"
                color="secondary"
                onClick={handleDialogOpen}
                disabled={isLoading}
                aria-label={deleteLabel}
            >
                {isPending ? <CircularProgress size={20} color="inherit" /> : "Delete"}
            </Button>

            <Dialog open={isDialogOpen} onClose={handleDialogClose} aria-labelledby={titleId}>
                <DialogTitle id={titleId}>Confirm delete</DialogTitle>
                <DialogContent>
                    <DialogContentText>Are you sure you want to delete this {type}?</DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={handleDialogClose} variant="outlined" autoFocus>
                        Cancel
                    </Button>
                    <Button onClick={handleConfirmDelete} variant="contained" color="error">
                        Delete
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
};

export default ViewModeAction;
