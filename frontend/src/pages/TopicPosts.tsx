import Post, { PostRequest } from "../types/Post";
import PostItem from "../components/PostItem";
import { readTopic, readTopicPosts } from "../api/topic";
import { useCreatePost } from "../hooks/posts";
import useSnackBar from "../hooks/useSnackBar";
import { useUser } from "../context/userContext";
import CreateDialog from "../components/CreateDialog";
import EmptyDisplay from "../components/EmptyDisplay";
import LoadingDisplay from "../components/LoadingDisplay";
import ErrorDisplay from "../components/ErrorDisplay";
import SortOrder, { DEFAULT_SORT_ORDER, postsSortOptions } from "../types/SortOrder";
import SortButton from "../components/SortButton";
import SearchBox from "../components/SearchBox";
import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Box, Breadcrumbs, Button, Link, Snackbar, TextField, Typography } from "@mui/material";
import { Link as RouterLink, useParams } from "react-router-dom";

const TopicPosts: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const topicID = Number(id);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [order, setOrder] = useState<SortOrder>(DEFAULT_SORT_ORDER);
    const { snackBar, showSnackBar, handleSnackBarClose } = useSnackBar();
    const { user } = useUser();
    const [draft, setDraft] = useState({ header: "", body: "" });
    const posts = useQuery<Post[]>({
        queryKey: ["topicPosts", topicID, order, searchTerm],
        queryFn: () => readTopicPosts(topicID, order, searchTerm),
        enabled: !!id,
    });
    const topic = useQuery({ queryKey: ["topic", topicID], queryFn: () => readTopic(topicID), enabled: !!id });
    const createPostMutation = useCreatePost(topicID, order);
    const handleCancel = () => {
        setIsModalOpen(false);
        setDraft({ header: "", body: "" });
    };
    const handleConfirm = () => {
        const header = draft.header.trim();
        const body = draft.body.trim();
        if (!header || !body) {
            showSnackBar("Header and body must not be empty!");
            return;
        }
        const newPost: PostRequest = { header, body, author: user, topicID };
        createPostMutation.mutate(newPost, {
            onSuccess: () => {
                handleCancel();
                showSnackBar("Post created successfully!");
            },
            onError: () => showSnackBar("Failed to create post."),
        });
    };
    return (
        <>
            <Breadcrumbs aria-label="Breadcrumb" separator="/" className="page-breadcrumbs">
                <Link component={RouterLink} to="/topics">
                    Topics
                </Link>
                <Typography component="span" aria-current="page">
                    {topic.data?.title || "Posts"}
                </Typography>
            </Breadcrumbs>
            <Box className="page-heading">
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="h1">{topic.data?.title || "Posts"}</Typography>
                    <Typography className="page-subtitle">
                        Conversations and questions shared by NUS students.
                    </Typography>
                </Box>
                <Button
                    variant="contained"
                    color="secondary"
                    aria-label="Create post"
                    className="page-action"
                    onClick={() => setIsModalOpen(true)}
                >
                    New post
                </Button>
            </Box>
            <Box className="discussion-list">
                {topic.isLoading && <LoadingDisplay />}
                {topic.isError && <ErrorDisplay type="topics" />}
                <Box className="discussion-toolbar">
                    <SearchBox
                        searchTerm={searchTerm}
                        setSearchTerm={setSearchTerm}
                        type="posts"
                        context={topic.data?.title}
                    />
                    <SortButton order={order} setOrder={setOrder} sortOptions={postsSortOptions} />
                </Box>
                {posts.isLoading && <LoadingDisplay />}
                {posts.isError && <ErrorDisplay type="posts" />}
                {!posts.isLoading && !posts.isError && !posts.data?.length && (
                    <EmptyDisplay
                        message="No posts found."
                        hint={searchTerm ? "Try a different search." : "Create a post to start the conversation."}
                    />
                )}
                {posts.data?.map((post) => (
                    <PostItem key={post.id} post={post} editable />
                ))}
            </Box>
            <CreateDialog
                open={isModalOpen}
                title="Create new post"
                confirmLabel="Create post"
                isSubmitting={createPostMutation.isPending}
                onConfirm={handleConfirm}
                onClose={handleCancel}
                onDismiss={() => setIsModalOpen(false)}
            >
                <TextField
                    autoFocus
                    fullWidth
                    value={draft.header}
                    required
                    label="Header"
                    disabled={createPostMutation.isPending}
                    onChange={(event) => setDraft({ ...draft, header: event.target.value })}
                />
                <TextField
                    fullWidth
                    value={draft.body}
                    required
                    label="Body"
                    disabled={createPostMutation.isPending}
                    multiline
                    rows={4}
                    onChange={(event) => setDraft({ ...draft, body: event.target.value })}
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

export default TopicPosts;
