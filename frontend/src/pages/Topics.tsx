import TopicItem from "../components/TopicItem";
import CreateDialog from "../components/CreateDialog";
import EmptyDisplay from "../components/EmptyDisplay";
import Topic, { TopicRequest } from "../types/Topic";
import { readTopics } from "../api/topic";
import { useCreateTopic } from "../hooks/topics";
import useSnackBar from "../hooks/useSnackBar";
import { useUser } from "../context/userContext";
import LoadingDisplay from "../components/LoadingDisplay";
import ErrorDisplay from "../components/ErrorDisplay";
import SortOrder, { DEFAULT_TOPIC_SORT_ORDER, topicsSortOptions } from "../types/SortOrder";
import SortButton from "../components/SortButton";
import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Box, Button, Snackbar, TextField, Typography } from "@mui/material";

const Topics: React.FC = () => {
    const [newTitle, setNewTitle] = useState("");
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [order, setOrder] = useState<SortOrder>(DEFAULT_TOPIC_SORT_ORDER);
    const { snackBar, showSnackBar, handleSnackBarClose } = useSnackBar();
    const createTopicMutation = useCreateTopic();
    const { user } = useUser();
    const { isLoading, isError, data } = useQuery<Topic[]>({
        queryKey: ["topics", order],
        queryFn: () => readTopics(order),
    });
    const handleCancel = () => {
        setIsModalOpen(false);
        setNewTitle("");
    };
    const handleConfirm = () => {
        if (!newTitle.trim()) {
            showSnackBar("Title must not be empty!");
            return;
        }
        const topic: TopicRequest = { title: newTitle.trim(), author: user };
        createTopicMutation.mutate(topic, {
            onSuccess: () => {
                handleCancel();
                showSnackBar("Topic created successfully!");
            },
            onError: () => showSnackBar("Failed to create topic."),
        });
    };
    return (
        <>
            <Box className="page-heading">
                <Box>
                    <Typography variant="h1">Topics</Typography>
                    <Typography className="page-subtitle">Find a conversation or start one of your own.</Typography>
                </Box>
                <Button
                    variant="contained"
                    color="secondary"
                    aria-label="Create topic"
                    className="page-action"
                    onClick={() => setIsModalOpen(true)}
                >
                    New topic
                </Button>
            </Box>
            <Box className="discussion-list">
                <Box className="discussion-toolbar">
                    <SortButton order={order} setOrder={setOrder} sortOptions={topicsSortOptions} />
                </Box>
                {isLoading && <LoadingDisplay />}
                {isError && <ErrorDisplay type="topics" />}
                {!isLoading && !isError && !data?.length && (
                    <EmptyDisplay message="No topics yet." hint="Create a topic to start a discussion." />
                )}
                {data?.map((topic) => (
                    <TopicItem key={topic.id} topic={topic} editable />
                ))}
            </Box>
            <CreateDialog
                open={isModalOpen}
                title="New topic name"
                confirmLabel="Create topic"
                isSubmitting={createTopicMutation.isPending}
                onConfirm={handleConfirm}
                onClose={handleCancel}
                onDismiss={() => setIsModalOpen(false)}
            >
                <TextField
                    autoFocus
                    fullWidth
                    value={newTitle}
                    required
                    label="Title"
                    disabled={createTopicMutation.isPending}
                    onChange={(event) => setNewTitle(event.target.value)}
                />
            </CreateDialog>
            <Snackbar
                open={snackBar.open}
                autoHideDuration={2500}
                onClose={handleSnackBarClose}
                message={snackBar.message}
                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            />
        </>
    );
};

export default Topics;
