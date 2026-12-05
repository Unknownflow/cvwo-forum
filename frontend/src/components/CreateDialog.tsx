import ModalActions from "./ModalActions";
import React, { useId, useRef } from "react";
import { Dialog, DialogContent, DialogTitle, Box } from "@mui/material";

type Props = {
    open: boolean;
    title: string;
    confirmLabel: string;
    isSubmitting: boolean;
    onConfirm: () => void;
    onClose: () => void;
    onDismiss: () => void;
    children: React.ReactNode;
};

const CreateDialog: React.FC<Props> = ({
    open,
    title,
    confirmLabel,
    isSubmitting,
    onConfirm,
    onClose,
    onDismiss,
    children,
}) => {
    const titleId = useId();
    const formRef = useRef<HTMLFormElement>(null);
    return (
        <Dialog
            open={open}
            onClose={isSubmitting ? undefined : onDismiss}
            aria-labelledby={titleId}
            slotProps={{
                transition: {
                    onEntered: () =>
                        formRef.current
                            ?.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea")
                            ?.focus(),
                },
            }}
        >
            <Box
                component="form"
                ref={formRef}
                onSubmit={(event: React.FormEvent) => {
                    event.preventDefault();
                    if (!isSubmitting) onConfirm();
                }}
            >
                <DialogTitle id={titleId}>{title}</DialogTitle>
                <DialogContent>
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5, pt: 1 }}>{children}</Box>
                </DialogContent>
                <ModalActions handleCancel={onClose} isSubmitting={isSubmitting} confirmLabel={confirmLabel} />
            </Box>
        </Dialog>
    );
};

export default CreateDialog;
