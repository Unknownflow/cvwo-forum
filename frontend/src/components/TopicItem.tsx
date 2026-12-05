import EditModeAction from "./EditModeAction";
import ViewModeAction from "./ViewModeAction";
import ErrorDisplay from "./ErrorDisplay";
import Topic from "../types/Topic";
import useSnackBar from "../hooks/useSnackBar";
import { useDeleteTopic, useUpdateTopic } from "../hooks/topics";
import { useUser } from "../context/userContext";
import React, { useState } from "react";
import {
    Box,
    Button,
    Card,
    CardActionArea,
    CardActions,
    CardContent,
    Snackbar,
    TextField,
    Typography,
} from "@mui/material";
import { useNavigate } from "react-router-dom";
import ArticleIcon from "@mui/icons-material/Article";

type Props = {
    topic: Topic;
    editable: boolean;
};

const TopicItem: React.FC<Props> = ({ topic, editable }) => {
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [newTitle, setNewTitle] = useState<string>("");
    const { snackBar, showSnackBar, handleSnackBarClose } = useSnackBar();
    const navigate = useNavigate();
    const updateTopicMutation = useUpdateTopic();
    const deleteTopicMutation = useDeleteTopic();
    const { user } = useUser();
    const isEditable = editable && topic.author == user;

    const handleNavigate = () => {
        navigate("/topics/" + topic.id + "/posts");
    };

    const handleConfirmEdit = () => {
        if (!newTitle.trim()) {
            showSnackBar("Title must not be empty!");
            return;
        }
        const newTopic: Topic = {
            ...topic,
            title: newTitle.trim(),
        };
        updateTopicMutation.mutate(newTopic, {
            onSuccess: () => {
                setIsEditing(false);
                showSnackBar("Successfully updated topic!");
            },
            onError: () => {
                showSnackBar("Failed to update topic.");
            },
        });
    };

    const handleStartEdit = () => {
        setIsEditing(true);
        setNewTitle(topic.title);
    };

    const handleCancelEdit = () => {
        setIsEditing(false);
    };

    const handleDelete = () => {
        deleteTopicMutation.mutate(topic.id, {
            onSuccess: () => {
                showSnackBar("Successfully deleted topic!");
            },
            onError: () => {
                showSnackBar("Failed to delete topic.");
            },
        });
    };

    const isLoading = updateTopicMutation.isPending || deleteTopicMutation.isPending;

    if (!topic) {
        return <ErrorDisplay type="topic" />;
    }

    return (
        <Card component="article" sx={{ width: "100%" }}>
            <Box sx={{ display: "flex", width: "100%", flexDirection: "column" }}>
                {isEditing ? (
                    <CardContent sx={{ flex: 1 }}>
                        <TextField
                            autoFocus
                            value={newTitle}
                            required
                            fullWidth
                            label="Title"
                            disabled={isLoading}
                            onChange={(event) => setNewTitle(event.target.value)}
                        />
                    </CardContent>
                ) : (
                    <CardActionArea
                        onClick={handleNavigate}
                        sx={{
                            flex: 1,
                            minWidth: 0,
                            display: "flex",
                            justifyContent: "left",
                            textAlign: "left",
                            overflowWrap: "anywhere",
                        }}
                    >
                        <CardContent sx={{ minWidth: 0 }}>
                            <Typography variant="h6" color="text.primary" component="h2">
                                {topic.title}
                            </Typography>
                        </CardContent>
                    </CardActionArea>
                )}
                <Box className="discussion-footer">
                    <Button
                        size="small"
                        startIcon={<ArticleIcon fontSize="small" />}
                        aria-label={`${topic.postsCount} posts in ${topic.title}`}
                        onClick={handleNavigate}
                        sx={{ color: "text.secondary", fontVariantNumeric: "tabular-nums" }}
                    >
                        {topic.postsCount} {topic.postsCount === 1 ? "post" : "posts"}
                    </Button>
                    {isEditable && (
                        <CardActions sx={{ flexShrink: 0, py: 0 }}>
                            {isEditing ? (
                                <EditModeAction
                                    handleCancelEdit={handleCancelEdit}
                                    handleConfirmEdit={handleConfirmEdit}
                                    isLoading={isLoading}
                                />
                            ) : (
                                <ViewModeAction
                                    handleStartEdit={handleStartEdit}
                                    handleDelete={handleDelete}
                                    isLoading={isLoading}
                                    isPending={deleteTopicMutation.isPending}
                                    type="topic"
                                />
                            )}
                        </CardActions>
                    )}
                </Box>
            </Box>
            <Snackbar
                open={snackBar.open}
                autoHideDuration={2500}
                onClose={handleSnackBarClose}
                message={snackBar.message}
                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            />
        </Card>
    );
};

export default TopicItem;
