import { readPost, readPostComments } from "../api/post";
import { useCreateComment } from "../hooks/comments";
import CommentItem from "../components/CommentItem";
import Comment, { CommentRequest } from "../types/Comment";
import useSnackBar from "../hooks/useSnackBar";
import { useUser } from "../context/userContext";
import PostItem from "../components/PostItem";
import CreateDialog from "../components/CreateDialog";
import EmptyDisplay from "../components/EmptyDisplay";
import LoadingDisplay from "../components/LoadingDisplay";
import ErrorDisplay from "../components/ErrorDisplay";
import SortOrder, { commentsSortOptions, DEFAULT_SORT_ORDER } from "../types/SortOrder";
import SortButton from "../components/SortButton";
import SearchBox from "../components/SearchBox";
import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import { Box, Breadcrumbs, Button, Link, Snackbar, TextField, Typography } from "@mui/material";

const PostComments: React.FC = () => {
    const { topicID, postID: postIDStr } = useParams<{ topicID: string; postID: string }>();
    const postID = Number(postIDStr);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [order, setOrder] = useState<SortOrder>(DEFAULT_SORT_ORDER);
    const [body, setBody] = useState("");
    const { snackBar, showSnackBar, handleSnackBarClose } = useSnackBar();
    const { user } = useUser();
    const comments = useQuery<Comment[]>({
        queryKey: ["postComments", postID, order, searchTerm],
        queryFn: () => readPostComments(postID, order, searchTerm),
        enabled: !!postIDStr,
    });
    const post = useQuery({ queryKey: ["post", postID], queryFn: () => readPost(postID), enabled: !!postIDStr });
    const createCommentMutation = useCreateComment(postID, order);
    const handleCancel = () => {
        setIsModalOpen(false);
        setBody("");
    };
    const handleConfirm = () => {
        if (!body.trim()) {
            showSnackBar("Body must not be empty!");
            return;
        }
        const comment: CommentRequest = { body: body.trim(), author: user, postID };
        createCommentMutation.mutate(comment, {
            onSuccess: () => {
                handleCancel();
                showSnackBar("Comment created successfully!");
            },
            onError: () => showSnackBar("Failed to create comment."),
        });
    };
    return (
        <>
            <Breadcrumbs aria-label="Breadcrumb" separator="/" className="page-breadcrumbs">
                <Link component={RouterLink} to="/topics">
                    Topics
                </Link>
                <Link component={RouterLink} to={`/topics/${topicID}/posts`}>
                    {post.data?.title || "Posts"}
                </Link>
                <Typography component="span" aria-current="page">
                    Comments
                </Typography>
            </Breadcrumbs>
            <Box className="page-heading">
                <Typography variant="h1">Comments</Typography>
                <Button
                    variant="contained"
                    color="secondary"
                    aria-label="Create comment"
                    className="page-action"
                    onClick={() => setIsModalOpen(true)}
                >
                    Add comment
                </Button>
            </Box>
            <Box className="discussion-list">
                {post.isLoading && <LoadingDisplay />}
                {post.isError && <ErrorDisplay type="posts" />}
                {post.data && (
                    <Box sx={{ mb: 1 }}>
                        <PostItem post={post.data} editable={false} />
                    </Box>
                )}
                <Box className="discussion-toolbar">
                    <SearchBox searchTerm={searchTerm} setSearchTerm={setSearchTerm} type="comments" />
                    <SortButton order={order} setOrder={setOrder} sortOptions={commentsSortOptions} />
                </Box>
                {comments.isLoading && <LoadingDisplay />}
                {comments.isError && <ErrorDisplay type="comments" />}
                {!comments.isLoading && !comments.isError && !comments.data?.length && (
                    <EmptyDisplay
                        message="No comments yet."
                        hint={searchTerm ? "Try a different search." : "Add a comment to join the conversation."}
                    />
                )}
                {comments.data?.map((comment) => (
                    <CommentItem key={comment.id} comment={comment} />
                ))}
            </Box>
            <CreateDialog
                open={isModalOpen}
                title="Create new comment"
                confirmLabel="Create comment"
                isSubmitting={createCommentMutation.isPending}
                onConfirm={handleConfirm}
                onClose={handleCancel}
                onDismiss={() => setIsModalOpen(false)}
            >
                <TextField
                    autoFocus
                    fullWidth
                    value={body}
                    required
                    label="Body"
                    disabled={createCommentMutation.isPending}
                    multiline
                    rows={4}
                    onChange={(event) => setBody(event.target.value)}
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

export default PostComments;
