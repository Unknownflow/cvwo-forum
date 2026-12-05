import User from "../types/User";
import { capitalizeFirstLetter, isAlphanumeric } from "../utils/utils";
import useSnackBar from "../hooks/useSnackBar";
import { useUser } from "../context/userContext";
import React, { FormEvent, useState } from "react";
import { Box, Button, CircularProgress, Snackbar, TextField, Typography } from "@mui/material";
import { useNavigate } from "react-router-dom";
import type { UseMutationResult } from "@tanstack/react-query";

type Props = {
    mutation: UseMutationResult<unknown, Error, User, unknown>;
    label: string;
};

const MIN_LENGTH = 8;
const MAX_LENGTH = 64;

const AuthForm: React.FC<Props> = ({ mutation, label }) => {
    const [username, setUsername] = useState<string>("");
    const [password, setPassword] = useState<string>("");
    const navigate = useNavigate();
    const { snackBar, showSnackBar, handleSnackBarClose } = useSnackBar();
    const { login } = useUser();

    const resetForm = () => {
        setPassword("");
        setUsername("");
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!username || !password) {
            showSnackBar("Please enter both username and password");
            return;
        }

        if (password.length < MIN_LENGTH) {
            showSnackBar(`Password should have a minimum of ${MIN_LENGTH} characters.`);
            return;
        }

        if (password.length > MAX_LENGTH) {
            showSnackBar(`Password should have a maximum of ${MAX_LENGTH} characters.`);
            return;
        }

        if (!isAlphanumeric(password)) {
            showSnackBar("Password should contain at least 1 uppercase character, 1 lowercase character and 1 number.");
            return;
        }

        mutation.mutate(
            { username, password },
            {
                onSuccess: () => {
                    resetForm();
                    navigate("/topics");
                    login(username);
                },
                onError: (error) => {
                    showSnackBar(error.message);
                },
            },
        );
    };

    const isLoading = mutation.isPending;

    return (
        <>
            <Typography variant="h1" sx={{ mb: 4 }}>
                {capitalizeFirstLetter(label)}
            </Typography>
            <Box component="form" onSubmit={handleSubmit} sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
                <TextField
                    value={username}
                    autoComplete="username"
                    fullWidth
                    label="Username"
                    placeholder="Enter username"
                    required
                    disabled={isLoading}
                    onChange={(event) => setUsername(event.target.value)}
                />
                <TextField
                    value={password}
                    autoComplete={label === "sign up" ? "new-password" : "current-password"}
                    helperText={
                        label === "sign up"
                            ? "8–64 characters, including an uppercase letter, a lowercase letter and a number."
                            : undefined
                    }
                    fullWidth
                    label="Password"
                    placeholder="Enter password"
                    required
                    disabled={isLoading}
                    type="password"
                    onChange={(event) => setPassword(event.target.value)}
                />
                <Button
                    type="submit"
                    variant="contained"
                    color="secondary"
                    disabled={isLoading}
                    startIcon={isLoading ? <CircularProgress size={16} color="inherit" /> : undefined}
                >
                    {mutation.isPending ? "Loading..." : capitalizeFirstLetter(label)}
                </Button>
            </Box>
            <Snackbar
                open={snackBar.open}
                autoHideDuration={2500}
                message={snackBar.message}
                onClose={handleSnackBarClose}
                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            />
        </>
    );
};

export default AuthForm;
