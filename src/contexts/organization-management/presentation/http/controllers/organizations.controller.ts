import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedPrincipal } from '../../../../identity-access/presentation/http/auth/contracts/authentication-strategy.js';
import { AuthType } from '../../../../identity-access/presentation/http/auth/contracts/auth-type.enum.js';
import { Auth } from '../../../../identity-access/presentation/http/auth/decorators/auth.decorator.js';
import { CurrentUser } from '../../../../identity-access/presentation/http/auth/decorators/current-user.decorator.js';
import {
  ApiProblemBadRequestResponse,
  ApiProblemResponse,
  ApiProblemServiceUnavailableResponse,
  ApiProblemUnauthorizedResponse,
} from '../../../../../shared/presentation/http/api-problem-response.decorator.js';
import { ActivateOrganizationCommand } from '../../../application/commands/activate-organization/activate-organization.command.js';
import { CreateOrganizationCommand } from '../../../application/commands/create-organization/create-organization.command.js';
import { SuspendOrganizationCommand } from '../../../application/commands/suspend-organization/suspend-organization.command.js';
import { TransferOrganizationOwnershipCommand } from '../../../application/commands/transfer-organization-ownership/transfer-organization-ownership.command.js';
import { UpdateOrganizationCommand } from '../../../application/commands/update-organization/update-organization.command.js';
import { GetMyOrganizationsQuery } from '../../../application/queries/get-my-organizations/get-my-organizations.query.js';
import { GetOrganizationByIdQuery } from '../../../application/queries/get-organization-by-id/get-organization-by-id.query.js';
import { CreateOrganizationResponseDto } from '../dto/create-organization-response.dto.js';
import { CreateOrganizationDto } from '../dto/create-organization.dto.js';
import { GetMyOrganizationsQueryDto } from '../dto/get-my-organizations-query.dto.js';
import { GetMyOrganizationsResponseDto } from '../dto/get-my-organizations-response.dto.js';
import { GetOrganizationByIdResponseDto } from '../dto/get-organization-by-id-response.dto.js';
import { OrganizationIdResponseDto } from '../dto/organization-id-response.dto.js';
import { TransferOrganizationOwnershipResponseDto } from '../dto/transfer-organization-ownership-response.dto.js';
import { TransferOrganizationOwnershipDto } from '../dto/transfer-organization-ownership.dto.js';
import { UpdateOrganizationDto } from '../dto/update-organization.dto.js';

@ApiTags('Organizations')
@Auth(AuthType.Bearer, AuthType.Cookie)
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create an Organization',
    description:
      'Creates a new active organization, registers the creator as an active member, and assigns the reserved ORGANIZATION_OWNER role atomically.',
  })
  @ApiBody({ type: CreateOrganizationDto })
  @ApiCreatedResponse({
    description: 'Organization created successfully.',
    type: CreateOrganizationResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'An organization with the supplied slug already exists.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The organization data violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async createOrganization(
    @Body() body: CreateOrganizationDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<CreateOrganizationResponseDto> {
    const result = await this.commandBus.execute(
      new CreateOrganizationCommand(principal.userId, {
        name: body.name,
        slug: body.slug,
      }),
    );

    return CreateOrganizationResponseDto.from(result);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'List My Organizations',
    description:
      'Retrieves a paginated list of organizations where the authenticated user has an active membership.',
  })
  @ApiOkResponse({
    description: 'Organizations retrieved successfully.',
    type: GetMyOrganizationsResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The query parameters are invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getMyOrganizations(
    @Query() query: GetMyOrganizationsQueryDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetMyOrganizationsResponseDto> {
    const result = await this.queryBus.execute(
      new GetMyOrganizationsQuery({
        actorUserId: principal.userId,
        ...(query.status === undefined ? {} : { status: query.status }),
        ...(query.search === undefined ? {} : { search: query.search }),
        page: query.page,
        pageSize: query.pageSize,
      }),
    );

    return GetMyOrganizationsResponseDto.from(result);
  }

  @Get(':organizationId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get Organization By ID',
    description:
      'Retrieves details of the specified organization after verifying actor authorization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiOkResponse({
    description: 'Organization retrieved successfully.',
    type: GetOrganizationByIdResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to view this organization.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The requested organization was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async getOrganizationById(
    @Param('organizationId') organizationId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<GetOrganizationByIdResponseDto> {
    const result = await this.queryBus.execute(
      new GetOrganizationByIdQuery({
        actorUserId: principal.userId,
        organizationId,
      }),
    );

    return GetOrganizationByIdResponseDto.from(result);
  }

  @Patch(':organizationId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update an Organization',
    description: 'Updates organization details such as its display name.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiBody({ type: UpdateOrganizationDto })
  @ApiOkResponse({
    description: 'Organization updated successfully.',
    type: OrganizationIdResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to update this organization.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The organization was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description: 'The organization is suspended.',
  })
  @ApiProblemResponse(HttpStatus.UNPROCESSABLE_ENTITY, {
    description: 'The organization data violates a domain business rule.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async updateOrganization(
    @Param('organizationId') organizationId: string,
    @Body() body: UpdateOrganizationDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<OrganizationIdResponseDto> {
    const result = await this.commandBus.execute(
      new UpdateOrganizationCommand(principal.userId, organizationId, {
        name: body.name,
      }),
    );

    return OrganizationIdResponseDto.from(result);
  }

  @Patch(':organizationId/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Suspend an Organization',
    description: 'Suspends an active organization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiOkResponse({
    description: 'Organization suspended successfully.',
    type: OrganizationIdResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to suspend this organization.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The organization was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async suspendOrganization(
    @Param('organizationId') organizationId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<OrganizationIdResponseDto> {
    const result = await this.commandBus.execute(
      new SuspendOrganizationCommand(principal.userId, organizationId),
    );

    return OrganizationIdResponseDto.from(result);
  }

  @Patch(':organizationId/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Activate an Organization',
    description: 'Reactivates a suspended organization.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiOkResponse({
    description: 'Organization activated successfully.',
    type: OrganizationIdResponseDto,
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description: 'The actor is not authorized to activate this organization.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'The organization was not found.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async activateOrganization(
    @Param('organizationId') organizationId: string,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<OrganizationIdResponseDto> {
    const result = await this.commandBus.execute(
      new ActivateOrganizationCommand(principal.userId, organizationId),
    );

    return OrganizationIdResponseDto.from(result);
  }

  @Patch(':organizationId/ownership')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Transfer Organization Ownership',
    description:
      'Transfers organization ownership and the reserved ORGANIZATION_OWNER role to an active organization member.',
  })
  @ApiParam({
    name: 'organizationId',
    description: 'The Organization identifier.',
  })
  @ApiBody({ type: TransferOrganizationOwnershipDto })
  @ApiOkResponse({
    description: 'Organization ownership transferred successfully.',
    type: TransferOrganizationOwnershipResponseDto,
  })
  @ApiProblemBadRequestResponse({
    description: 'The request body is invalid.',
  })
  @ApiProblemUnauthorizedResponse({
    description: 'Authentication is required.',
  })
  @ApiProblemResponse(HttpStatus.FORBIDDEN, {
    description:
      'Only the current organization owner can transfer ownership.',
  })
  @ApiProblemResponse(HttpStatus.NOT_FOUND, {
    description: 'Organization, target user, or membership was not found.',
  })
  @ApiProblemResponse(HttpStatus.CONFLICT, {
    description:
      'Organization is suspended, target user is inactive, or target membership is not active.',
  })
  @ApiProblemServiceUnavailableResponse({
    description: 'A required dependency is unavailable.',
  })
  async transferOwnership(
    @Param('organizationId') organizationId: string,
    @Body() body: TransferOrganizationOwnershipDto,
    @CurrentUser() principal: AuthenticatedPrincipal,
  ): Promise<TransferOrganizationOwnershipResponseDto> {
    const result = await this.commandBus.execute(
      new TransferOrganizationOwnershipCommand(
        principal.userId,
        organizationId,
        body.newOwnerUserId,
      ),
    );

    return TransferOrganizationOwnershipResponseDto.from(result);
  }
}
